import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { createRequire } from "node:module";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const backendRequire = createRequire(
  new URL("../../backend/package.json", import.meta.url),
);
const { MongoClient, ObjectId } = backendRequire("mongodb");
const argon2 = backendRequire("argon2");
const { addKhouribga, id: khouribgaId } = backendRequire(
  "../database/scripts/seed-khouribga.js",
);
const { createTestAdmin, deactivateTestAdmin, marker: demoAdminMarker } = backendRequire(
  "../backend/scripts/demo-admin.js",
);
const uri = "mongodb://127.0.0.1:27017";
const databaseName = "local_services_integration_test";
const runId = randomUUID();
const password = `E2e-${randomBytes(18).toString("hex")}!`;
const accounts = Object.fromEntries(
  ["CLIENT", "PROVIDER", "ADMIN"].map((role) => [
    role,
    {
      _id: new ObjectId(),
      email: `e2e-${runId}-${role.toLowerCase()}@example.invalid`,
      role,
    },
  ]),
);
const professionId = new ObjectId(),
  providerId = new ObjectId();
const extraSlugs = [];
let client, db;

test.beforeAll(async () => {
  client = new MongoClient(uri);
  await client.connect();
  db = client.db(databaseName);
  if (
    db.databaseName !== "local_services_integration_test" ||
    uri !== "mongodb://127.0.0.1:27017"
  )
    throw new Error("Refusing non-test database");
  const now = new Date(),
    passwordHash = await argon2.hash(password);
  await db.collection("users").insertMany(
    Object.values(accounts).map((user) => ({
      ...user,
      passwordHash,
      profile: { firstName: "Essai", lastName: user.role },
      isActive: true,
      createdAt: now,
      updatedAt: now,
    })),
  );
  await db.collection("professions").insertOne({
    _id: professionId,
    name: `Métier ${runId}`,
    slug: `e2e-${runId}`,
    isActive: true,
    createdAt: now,
  });
  await db.collection("providers").insertOne({
    _id: providerId,
    userId: accounts.PROVIDER._id,
    fullName: `Prestataire ${runId}`,
    profession: { id: professionId, name: `Métier ${runId}` },
    description: "Profil isolé pour tests de bout en bout.",
    contact: { phone: "+212600000123" },
    location: { type: "Point", coordinates: [-7.5898, 33.5731] },
    rating: { average: null, count: 0 },
    availability: { status: "available", updatedAt: now },
    isPublished: true,
    createdAt: now,
    updatedAt: now,
  });
});

test.afterAll(async () => {
  if (!client) return;
  try {
    if (!db || db.databaseName !== databaseName)
      throw new Error("Refusing cleanup outside test database");
    const ids = Object.values(accounts).map((user) => user._id);
    await db
      .collection("reviews")
      .deleteMany({ $or: [{ providerId }, { clientId: { $in: ids } }] });
    await db.collection("refresh_tokens").deleteMany({ userId: { $in: ids } });
    await db
      .collection("providers")
      .deleteOne({ _id: providerId, userId: accounts.PROVIDER._id });
    await db.collection("professions").deleteMany({
      $or: [{ _id: professionId }, { slug: { $in: extraSlugs } }],
    });
    await db.collection("users").deleteMany({ _id: { $in: ids } });
  } finally {
    await client.close();
  }
});

async function login(page, role) {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.getByLabel("Adresse e-mail").fill(accounts[role].email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(
    new RegExp(
      role === "CLIENT"
        ? "/account$"
        : role === "PROVIDER"
          ? "/provider/dashboard$"
          : "/admin$",
    ),
  );
}
async function noHorizontalOverflow(page) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth,
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport + 1);
}
async function acceptNextDialog(page) {
  page.once("dialog", (dialog) => dialog.accept());
}
async function visualCheck(page, width, name) {
  const directory = process.env.SERVICEQRIB_VISUAL_DIR;
  if (!directory || ![320, 1440].includes(width)) return;
  await mkdir(directory, { recursive: true });
  await page.screenshot({
    path: path.join(directory, `${width}-${name}.png`),
    animations: "disabled",
  });
}

test("le lien d'évitement place le focus sur le contenu principal", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Les bons services/ })).toBeVisible();
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Aller au contenu" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#contenu")).toBeFocused();
  await expect(page.getByRole("main")).toBeVisible();
});

test("administrateur temporaire : dashboard, désactivation et sessions révoquées", async ({ page }) => {
  const email = `qa-${randomUUID()}@example.invalid`;
  const temporaryPassword = randomBytes(24).toString("hex");
  let user, created = false;
  expect(db.databaseName).toBe("local_services_integration_test");
  try {
    await createTestAdmin(client, email, temporaryPassword);
    created = true;
    user = await db.collection("users").findOne({ email, demoAdmin: demoAdminMarker });
    expect(user).toBeTruthy();
    await page.goto("/login");
    await page.getByLabel("Adresse e-mail").fill(email);
    await page.getByLabel("Mot de passe").fill(temporaryPassword);
    await page.getByRole("button", { name: "Se connecter" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { name: "Qualité du jeu de données" })).toBeVisible();
    await expect(page.getByText(/coordonnées invalides/)).toBeVisible();
    expect(db.databaseName).toBe("local_services_integration_test");
    await deactivateTestAdmin(client, email, temporaryPassword);
    expect(await db.collection("refresh_tokens").countDocuments({ userId: user._id, revokedAt: null })).toBe(0);
    await page.reload();
    await expect(page).toHaveURL(/\/login$/);
  } finally {
    if (created) {
      expect(db.databaseName).toBe("local_services_integration_test");
      user ||= await db.collection("users").findOne({ email, demoAdmin: demoAdminMarker });
      if (user) {
        await db.collection("refresh_tokens").deleteMany({ userId: user._id });
        await db.collection("users").deleteOne({ _id: user._id, demoAdmin: demoAdminMarker });
      }
    }
  }
});

test("un marqueur est accessible au clavier et ouvre le profil correspondant", async ({ page }) => {
  await page.goto(`/search?latitude=33.5731&longitude=-7.5898&professionId=${professionId}`);
  const marker = page.getByRole("button", { name: `Profil de Prestataire ${runId}` });
  await expect(marker).toBeVisible();
  await marker.focus();
  await expect(marker).toBeFocused();
  await page.keyboard.press("Enter");
  const popup = page.locator(".leaflet-popup");
  await expect(popup).toContainText(`Prestataire ${runId}`);
  await popup.getByRole("link", { name: "Voir le profil" }).click();
  await expect(page).toHaveURL(new RegExp(`/providers/${providerId}$`));
});

for (const width of [320, 360, 390, 768, 1024, 1440, 1920]) {
  test(`parcours réels CLIENT, PROVIDER et ADMIN à ${width} px`, async ({
    browser,
  }) => {
    const viewport = { width, height: 860 };
    const clientContext = await browser.newContext({ viewport });
    const providerContext = await browser.newContext({ viewport });
    const adminContext = await browser.newContext({ viewport });
    const clientPage = await clientContext.newPage(),
      providerPage = await providerContext.newPage(),
      adminPage = await adminContext.newPage();
    const errors = [];
    for (const page of [clientPage, providerPage, adminPage])
      page.on("pageerror", (error) => errors.push(error.message));
    try {
      await clientPage.goto("/");
      await expect(
        clientPage.getByRole("heading", { name: /Les bons services/ }),
      ).toBeVisible();
      await visualCheck(clientPage, width, "accueil");
      await clientPage.goto("/login");
      await expect(
        clientPage.getByRole("heading", { name: "Se connecter" }),
      ).toBeVisible();
      await visualCheck(clientPage, width, "connexion");
      await clientPage.goto("/register");
      await expect(
        clientPage.getByRole("heading", { name: "Créer un compte" }),
      ).toBeVisible();
      await visualCheck(clientPage, width, "inscription");
      await clientPage.goto("/search");
      await expect(
        clientPage.getByRole("heading", {
          name: "Trouvez le bon professionnel",
        }),
      ).toBeVisible();
      await visualCheck(clientPage, width, "recherche-liste");
      if (width <= 700) {
        await clientPage
          .getByRole("button", { name: "Masquer les filtres" })
          .click();
        await expect(clientPage.getByLabel("Note minimale")).toBeHidden();
        await clientPage
          .getByRole("button", { name: "Afficher les filtres" })
          .click();
        await expect(clientPage.getByLabel("Note minimale")).toBeVisible();
        await clientPage
          .getByRole("button", { name: "Carte", exact: true })
          .click();
      }
      await expect(clientPage.locator(".map-container")).toBeVisible();
      await visualCheck(clientPage, width, "recherche");
      await noHorizontalOverflow(clientPage);
      await login(clientPage, "CLIENT");
      await expect(
        clientPage.getByRole("heading", { name: "Mon compte" }),
      ).toBeVisible();
      await visualCheck(clientPage, width, "client");
      await clientPage.getByLabel("Prénom").fill("Essai");
      await clientPage.getByRole("button", { name: "Enregistrer" }).click();
      await expect(
        clientPage.getByText("Vos informations ont été enregistrées."),
      ).toBeVisible();
      await clientPage.goto(`/providers/${providerId}`);
      await expect(
        clientPage.getByRole("heading", { name: `Prestataire ${runId}` }),
      ).toBeVisible();
      await visualCheck(clientPage, width, "fiche");
      await clientPage.getByLabel("Commentaire").fill(`Avis E2E ${width}`);
      await clientPage
        .getByRole("button", { name: "Envoyer mon avis" })
        .click();
      await expect(clientPage.getByText(/attend une modération/)).toBeVisible();
      await clientPage.goto("/account/reviews");
      await expect(clientPage.getByText(`Avis E2E ${width}`)).toBeVisible();
      await expect(
        clientPage.getByText("En attente", { exact: true }),
      ).toBeVisible();
      await noHorizontalOverflow(clientPage);

      await login(providerPage, "PROVIDER");
      await expect(
        providerPage.getByRole("heading", {
          name: "Bonjour, bienvenue dans votre espace",
        }),
      ).toBeVisible();
      await visualCheck(providerPage, width, "prestataire");
      await providerPage.goto("/provider/profile");
      await expect(providerPage.getByLabel("Nom professionnel")).toHaveValue(
        `Prestataire ${runId}`,
      );
      await providerPage
        .getByLabel("Description")
        .fill(`Description mise à jour ${width}`);
      await providerPage.getByRole("button", { name: "Enregistrer" }).click();
      await expect(providerPage.getByText("Profil enregistré.")).toBeVisible();
      await acceptNextDialog(providerPage);
      await providerPage
        .getByRole("button", { name: "Dépublier mon profil" })
        .click();
      await expect(
        providerPage.getByText(/Votre profil est dépublié/),
      ).toBeVisible();
      await providerPage.reload();
      await expect(
        providerPage.getByText(/Votre profil est dépublié/),
      ).toBeVisible();
      await noHorizontalOverflow(providerPage);

      await login(adminPage, "ADMIN");
      await expect(
        adminPage.getByRole("heading", { name: "Qualité du jeu de données" }),
      ).toBeVisible();
      await expect(adminPage.getByText(/coordonnées invalides/)).toBeVisible();
      await visualCheck(adminPage, width, "administration");
      await noHorizontalOverflow(adminPage);
      await adminPage.goto("/admin/providers");
      const providerRow = adminPage
        .getByRole("row")
        .filter({ hasText: `Prestataire ${runId}` });
      await expect(providerRow).toBeVisible();
      await acceptNextDialog(adminPage);
      await providerRow
        .getByRole("button", { name: "Publier", exact: true })
        .click();
      await expect(
        providerRow.getByRole("button", { name: "Dépublier" }),
      ).toBeVisible();
      await adminPage.goto("/admin/reviews");
      await adminPage
        .getByLabel("Identifiant du prestataire")
        .fill(providerId.toHexString());
      await adminPage.getByRole("button", { name: "Filtrer" }).click();
      const reviewRow = adminPage
        .getByRole("row")
        .filter({ hasText: `Avis E2E ${width}` });
      await expect(reviewRow).toBeVisible();
      await acceptNextDialog(adminPage);
      await reviewRow.getByRole("button", { name: "Publier" }).click();
      await expect(
        reviewRow.getByText("Publié", { exact: true }),
      ).toBeVisible();
      await clientPage.reload();
      await expect(
        clientPage.getByText("Publié", { exact: true }),
      ).toBeVisible();
      await acceptNextDialog(clientPage);
      await clientPage.getByRole("button", { name: "Supprimer" }).click();
      await expect(
        clientPage.getByText("Vous n’avez pas encore d’avis"),
      ).toBeVisible();

      await adminPage.goto("/admin/professions");
      await adminPage.getByRole("button", { name: "Ajouter" }).click();
      const slug = `e2e-${runId}-${width}`;
      extraSlugs.push(slug);
      await adminPage
        .getByLabel("Nom", { exact: true })
        .fill(`Profession E2E ${width} ${runId}`);
      await adminPage.getByLabel("Slug").fill(slug);
      await acceptNextDialog(adminPage);
      await adminPage.getByRole("button", { name: "Enregistrer" }).click();
      const professionRow = adminPage
        .getByRole("row")
        .filter({ hasText: slug });
      await expect(professionRow).toBeVisible();
      await acceptNextDialog(adminPage);
      await professionRow.getByRole("button", { name: "Supprimer" }).click();
      await expect(professionRow).toHaveCount(0);
      await adminPage.goto("/admin/users");
      const clientRow = adminPage
        .getByRole("row")
        .filter({ hasText: accounts.CLIENT.email });
      await expect(clientRow).toBeVisible();
      await acceptNextDialog(adminPage);
      await clientRow.getByRole("button", { name: "Désactiver" }).click();
      await expect(
        clientRow.getByRole("button", { name: "Activer", exact: true }),
      ).toBeVisible();
      await acceptNextDialog(adminPage);
      await clientRow
        .getByRole("button", { name: "Activer", exact: true })
        .click();
      await expect(
        clientRow.getByRole("button", { name: "Désactiver" }),
      ).toBeVisible();
      await noHorizontalOverflow(adminPage);
      expect(errors).toEqual([]);
    } finally {
      await Promise.all([
        clientContext.close(),
        providerContext.close(),
        adminContext.close(),
      ]);
    }
  });
}

test("géolocalisation simulée à la faculté et refus de permission", async ({
  browser,
}) => {
  const ids = Array.from({ length: 20 }, (_, index) =>
    khouribgaId("user", index),
  );
  const profiles = Array.from({ length: 20 }, (_, index) =>
    khouribgaId("provider", index),
  );
  expect(
    await db.collection("users").countDocuments({ _id: { $in: ids } }),
  ).toBe(0);
  expect(
    await db.collection("providers").countDocuments({ _id: { $in: profiles } }),
  ).toBe(0);
  let inserted = false,
    allowed,
    denied;
  try {
    expect(await addKhouribga(client)).toBe(20);
    inserted = true;
    allowed = await browser.newContext({
      permissions: ["geolocation"],
      geolocation: { latitude: 32.87008, longitude: -6.90407 },
    });
    const page = await allowed.newPage();
    await page.goto("/search");
    const nearby = page.waitForResponse(
      (response) =>
        response.url().includes("/api/providers/nearby?") &&
        response.status() === 200,
    );
    await page.getByRole("button", { name: "Utiliser ma position" }).click();
    const response = await nearby;
    const body = await response.json();
    expect(body.pagination.total).toBe(20);
    expect(new URL(response.url()).searchParams.get("radius")).toBe("10000");
    await expect(
      page.getByRole("heading", { name: "20 résultats" }),
    ).toBeVisible();
    denied = await browser.newContext({ permissions: [] });
    const deniedPage = await denied.newPage();
    await deniedPage.goto("/search");
    await deniedPage
      .getByRole("button", { name: "Utiliser ma position" })
      .click();
    await expect(deniedPage.getByRole("alert")).toContainText(
      "Accès à la position refusé",
    );
  } finally {
    if (allowed) await allowed.close();
    if (denied) await denied.close();
    if (inserted) {
      await db
        .collection("providers")
        .deleteMany({ _id: { $in: profiles }, userId: { $in: ids } });
      await db.collection("users").deleteMany({
        _id: { $in: ids },
        email: /^khouribga\.provider\d\d@serviceqrib\.test$/,
      });
    }
  }
});

test("rotations simultanées entre onglets et changement de compte", async ({
  browser,
}) => {
  const context = await browser.newContext();
  try {
    const one = await context.newPage();
    await login(one, "CLIENT");
    const cookie = (await context.cookies()).find(
      (item) => item.name === "refreshToken",
    );
    expect(cookie?.httpOnly).toBe(true);
    const tokenHash = createHash("sha256").update(cookie.value).digest("hex");
    const original = await db
      .collection("refresh_tokens")
      .findOne({ tokenHash });
    expect(original).toBeTruthy();
    const two = await context.newPage();
    await two.goto("/account");
    await expect(
      two.getByRole("heading", { name: "Mon compte" }),
    ).toBeVisible();
    const statuses = [];
    for (const page of [one, two])
      page.on("response", (response) => {
        if (response.url().endsWith("/api/auth/refresh"))
          statuses.push(response.status());
      });
    await Promise.all([one.reload(), two.reload()]);
    await expect(
      one.getByRole("heading", { name: "Mon compte" }),
    ).toBeVisible();
    await expect(
      two.getByRole("heading", { name: "Mon compte" }),
    ).toBeVisible();
    expect(statuses).toEqual([200, 200]);
    expect(
      await db
        .collection("refresh_tokens")
        .countDocuments({ familyId: original.familyId, revokedAt: null }),
    ).toBe(1);
    expect(
      await one.evaluate(() => ({
        local: localStorage.length,
        session: sessionStorage.length,
      })),
    ).toEqual({ local: 0, session: 0 });
    await login(two, "ADMIN");
    await expect(one).toHaveURL(/\/login$/);
    await expect(
      two.getByRole("heading", { name: "Administration", exact: true }),
    ).toBeVisible();
  } finally {
    await context.close();
  }
});

test("accessibilité automatisée des pages publiques", async ({ page }) => {
  for (const route of ["/", "/search", "/login", "/register"]) {
    await page.goto(route);
    await expect(page.locator("main, .hero").first()).toBeVisible();
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(
      result.violations.map((item) => ({
        id: item.id,
        targets: item.nodes.map((node) => node.target),
      })),
      route,
    ).toEqual([]);
  }
});

test("accessibilité automatisée des espaces connectés et navigation clavier", async ({
  browser,
}) => {
  for (const [role, routes] of [
    ["CLIENT", ["/account", "/account/reviews"]],
    ["PROVIDER", ["/provider/dashboard", "/provider/profile"]],
    [
      "ADMIN",
      [
        "/admin",
        "/admin/providers",
        "/admin/professions",
        "/admin/reviews",
        "/admin/users",
      ],
    ],
  ]) {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    try {
      const page = await context.newPage();
      await login(page, role);
      for (const route of routes) {
        await page.goto(route);
        await expect(page.locator("main h1")).toBeVisible();
        if (route.startsWith("/admin/") && route !== "/admin")
          await expect(page.locator("tbody tr").first()).toBeVisible();
        if (route === "/provider/profile")
          await expect(page.getByLabel("Nom professionnel")).toBeVisible();
        const result = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze();
        expect(
          result.violations.map((item) => ({
            id: item.id,
            targets: item.nodes.map((node) => node.target),
          })),
          `${role} ${route}`,
        ).toEqual([]);
      }
      await page.goto("/");
      await page.keyboard.press("Tab");
      await expect(
        page.getByRole("link", { name: "Aller au contenu" }),
      ).toBeFocused();
      const focus = await page.locator(":focus-visible").count();
      expect(focus).toBe(1);
      expect(
        await page.evaluate(
          () => matchMedia("(prefers-reduced-motion: reduce)").matches,
        ),
      ).toBe(true);
      await expect(page.locator(".category-card").first()).toBeVisible();
      const transition = await page
        .locator(".category-card")
        .first()
        .evaluate((element) => getComputedStyle(element).transitionDuration);
      expect(parseFloat(transition)).toBeLessThanOrEqual(0.001);
    } finally {
      await context.close();
    }
  }
});

test("confirmation annulée conserve le focus et la profession", async ({
  page,
}) => {
  await login(page, "ADMIN");
  await page.goto("/admin/professions");
  const row = page.getByRole("row").filter({ hasText: `Métier ${runId}` });
  const button = row.getByRole("button", { name: "Supprimer" });
  await expect(button).toBeVisible();
  page.once("dialog", (dialog) => dialog.dismiss());
  await button.click();
  await expect(button).toBeFocused();
  await expect(row).toBeVisible();
});

test("autorisations et origine CSRF sont imposées par le backend", async ({
  request,
}) => {
  const loginResponse = await request.post("/api/auth/login", {
    data: { email: accounts.CLIENT.email, password },
  });
  expect(loginResponse.status()).toBe(200);
  const { accessToken } = (await loginResponse.json()).data;
  const headers = { Authorization: `Bearer ${accessToken}` };
  expect((await request.get("/api/admin/users", { headers })).status()).toBe(
    403,
  );
  expect((await request.get("/api/providers/me", { headers })).status()).toBe(
    403,
  );
  expect(
    (
      await request.patch("/api/users/me", { headers, data: { role: "ADMIN" } })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post("/api/auth/refresh", {
        headers: { Origin: "http://invalid.example" },
      })
    ).status(),
  ).toBe(403);
});
