import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { AppShell } from "~/client/shared/components/terminal/AppShell";
import { container } from "~/client/shared/container";
import { getDictionary } from "~/client/shared/i18n/dictionary";
import { useApp } from "~/client/shared/stores/app";
import type { PrefsDTO } from "~/shared/contracts/http/prefs";
import { DEFAULT_PREFS } from "~/shared/contracts/http/prefs-cookie";

const mockedPrefs = vi.hoisted(() => ({
  current: { locale: "en", theme: "dark", palette: "barro" } as PrefsDTO,
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, ...props }: { children: ReactNode; to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useRouter: () => ({ invalidate: vi.fn() }),
}));

vi.mock("~/client/shared/hooks/usePrefs", () => ({
  usePrefs: () => mockedPrefs.current,
}));

const dictionary = getDictionary("en");

beforeEach(() => {
  mockedPrefs.current = { locale: "en", theme: "dark", palette: "barro" };
  useApp.setState({ prefs: { ...DEFAULT_PREFS, locale: "en" } });
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockReturnValue({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  );
});

afterEach(() => {
  delete document.documentElement.dataset.palette;
});

describe("AppShell", () => {
  test("marks the active module among the top-level tabs", () => {
    render(
      <AppShell activePath="/todo" dictionary={dictionary} title="Todos">
        <p>content</p>
      </AppShell>,
    );

    const links = screen.getAllByRole("link", { name: dictionary.nav.todo });
    expect(links[0]).toHaveAttribute("aria-current", "page");
    expect(
      screen.getAllByRole("link", { name: dictionary.nav.notes })[0],
    ).not.toHaveAttribute("aria-current");
  });

  test("opens the navigation drawer from the menu button on small screens", async () => {
    const user = userEvent.setup();
    render(
      <AppShell activePath="/todo" dictionary={dictionary} title="Todos">
        <p>content</p>
      </AppShell>,
    );

    await user.click(
      screen.getByRole("button", { name: dictionary.common.openNavigation }),
    );

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  test("keeps privacy and log out in the more menu", async () => {
    const user = userEvent.setup();
    render(
      <AppShell
        activePath="/todo"
        dictionary={dictionary}
        showLogout
        title="Todos"
      >
        <p>content</p>
      </AppShell>,
    );

    await user.click(
      screen.getByRole("button", { name: dictionary.common.more }),
    );

    expect(
      await screen.findByRole("menuitem", { name: dictionary.nav.privacy }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: dictionary.common.logout }),
    ).toBeInTheDocument();
  });

  test("leads to the connected apps from both menus, once signed in", async () => {
    const user = userEvent.setup();
    const { common, nav } = dictionary;
    const page = (isSignedIn: boolean) => (
      <AppShell dictionary={dictionary} showLogout={isSignedIn} title="Home">
        <p>content</p>
      </AppShell>
    );
    const { rerender } = render(page(false));
    await user.click(screen.getByRole("button", { name: common.more }));
    await screen.findByRole("menuitem", { name: nav.privacy });
    expect(
      screen.queryByRole("menuitem", { name: nav.connectedApps }),
    ).not.toBeInTheDocument();

    rerender(page(true));
    expect(
      await screen.findByRole("menuitem", { name: nav.connectedApps }),
    ).toHaveAttribute("href", "/connected-apps");
    await user.keyboard("{Escape}");
    await user.click(
      screen.getByRole("button", { name: common.openNavigation }),
    );
    expect(
      within(await screen.findByRole("dialog")).getByRole("link", {
        name: nav.connectedApps,
      }),
    ).toHaveAttribute("href", "/connected-apps");
  });

  test("renders signed-out pages without the module navigation", () => {
    render(
      <AppShell dictionary={dictionary} showNavigation={false} title="Sign in">
        <p>content</p>
      </AppShell>,
    );

    expect(
      screen.queryByRole("link", { name: dictionary.nav.todo }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("content")).toBeInTheDocument();
  });

  test("switches the page to the Lila theme from the title bar", async () => {
    const user = userEvent.setup();
    render(
      <AppShell activePath="/todo" dictionary={dictionary} title="Todos">
        <p>content</p>
      </AppShell>,
    );

    await user.click(
      screen.getAllByRole("button", {
        name: dictionary.common.palettes.lila,
      })[0],
    );

    expect(document.documentElement.dataset.palette).toBe("lila");
  });

  test("offers every palette and marks the current one", () => {
    mockedPrefs.current = { locale: "en", theme: "dark", palette: "favo" };
    render(
      <AppShell activePath="/todo" dictionary={dictionary} title="Todos">
        <p>content</p>
      </AppShell>,
    );

    const [picker] = screen.getAllByRole("group", {
      name: dictionary.common.palettes.label,
    });
    const swatches = within(picker).getAllByRole("button");
    expect(swatches.map((swatch) => swatch.getAttribute("aria-label"))).toEqual(
      [
        dictionary.common.palettes.barro,
        dictionary.common.palettes.favo,
        dictionary.common.palettes.lila,
      ],
    );
    expect(
      swatches.map((swatch) => swatch.getAttribute("aria-pressed")),
    ).toEqual(["false", "true", "false"]);
  });

  test("shows the light-letter wordmark in the dark theme", () => {
    render(
      <AppShell activePath="/todo" dictionary={dictionary} title="Todos">
        <p>content</p>
      </AppShell>,
    );

    expect(
      screen.getByRole("link", { name: "The Chatbot" }).querySelector("img"),
    ).toHaveAttribute("src", "/brand/logo-dark.svg");
  });

  test("keeps the light wordmark while Favo is on", () => {
    mockedPrefs.current = { locale: "en", theme: "light", palette: "favo" };
    render(
      <AppShell activePath="/todo" dictionary={dictionary} title="Todos">
        <p>content</p>
      </AppShell>,
    );

    expect(
      screen.getByRole("link", { name: "The Chatbot" }).querySelector("img"),
    ).toHaveAttribute("src", "/brand/logo-light.svg");
  });

  test("remembers access only in the browser and only from a signed-in screen", async () => {
    const hasWebAccess = vi
      .spyOn(container.get("ISessionRepository"), "hasWebAccess")
      .mockResolvedValue(true);
    const signedIn = (
      <AppShell dictionary={dictionary} showLogout title="Todos">
        <p>content</p>
      </AppShell>
    );
    useApp.getState().expireSession();
    renderToString(signedIn);
    render(
      <AppShell dictionary={dictionary} title="Artifact">
        <p>content</p>
      </AppShell>,
    );
    await useApp.getState().hasWebAccess();
    expect(hasWebAccess).toHaveBeenCalledOnce();

    render(signedIn);
    await useApp.getState().hasWebAccess();
    expect(hasWebAccess).toHaveBeenCalledOnce();
  });
});
