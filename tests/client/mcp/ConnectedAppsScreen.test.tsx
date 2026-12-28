import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { container } from "~/client/shared/container";
import { getDictionary } from "~/client/shared/i18n/dictionary";
import { useApp } from "~/client/shared/stores/app";
import type { IConnectedAppRepository } from "~/modules/mcp/client/app/repositories/IConnectedAppRepository";
import { ConnectedAppsScreen } from "~/modules/mcp/client/screens/ConnectedAppsScreen";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, ...props }: { children: ReactNode; to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useRouter: () => ({ invalidate: vi.fn() }),
}));

vi.mock("~/client/shared/hooks/usePrefs", () => ({
  usePrefs: () => ({ locale: "en", theme: "dark", palette: "barro" }),
}));

const t = getDictionary("en").connectedAppsPage;
const claude = {
  clientId: "00000000-0000-4000-8000-000000000701",
  name: "Claude",
  redirectHosts: ["claude.ai"],
  connectedAt: "2026-12-01T12:00:00.000Z",
  lastActiveAt: "2026-12-03T12:00:00.000Z",
};
const impostor = {
  ...claude,
  clientId: "00000000-0000-4000-8000-000000000702",
  name: undefined,
  redirectHosts: ["localhost:8787", "claude.ai.attacker.example"],
};

function register(overrides: Partial<IConnectedAppRepository> = {}) {
  const repository: IConnectedAppRepository = {
    listConnectedApps: vi.fn(async () => [claude, impostor]),
    revokeConnectedApp: vi.fn(async () => {}),
    ...overrides,
  };
  container.register("IConnectedAppRepository", repository);
  return repository;
}

function disconnectButton(name: string) {
  return screen.findByRole("button", {
    name: t.revokeLabel.replace("{name}", name),
  });
}

async function disconnect(name: string) {
  const user = userEvent.setup();
  await user.click(await disconnectButton(name));
  const dialog = await screen.findByRole("alertdialog");
  expect(dialog).toHaveTextContent(t.revokeTitle.replace("{name}", name));
  await user.click(
    within(dialog).getByRole("button", { name: t.revokeAction }),
  );
}

beforeEach(() => {
  useApp.getState().resetConnectedApps();
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockReturnValue({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  );
});

describe("ConnectedAppsScreen", () => {
  test("shows each app with where its access goes, and flags the addresses it does not know", async () => {
    register();
    render(<ConnectedAppsScreen />);
    expect(screen.getByText(t.loading)).toBeInTheDocument();

    expect(await screen.findByText("claude.ai")).toBeInTheDocument();
    expect(screen.queryByText(t.loading)).not.toBeInTheDocument();
    expect(screen.getByText(t.unknownApp)).toBeInTheDocument();
    expect(
      screen.getAllByText("Connected Dec 1, 2026 · Last active Dec 3, 2026"),
    ).toHaveLength(2);
    expect(
      screen.getAllByText(t.untrustedHost).map((badge) => {
        return badge.closest("li")?.textContent;
      }),
    ).toEqual([`claude.ai.attacker.example${t.untrustedHost}`]);
    expect(
      screen.getByText(t.subtitle.replace("{days}", "90")),
    ).toBeInTheDocument();
  });

  test("disconnects an app only after a confirmation", async () => {
    const user = userEvent.setup();
    const repository = register();
    render(<ConnectedAppsScreen />);

    await user.click(await disconnectButton("Claude"));
    await user.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: t.cancelAction,
      }),
    );
    expect(repository.revokeConnectedApp).not.toHaveBeenCalled();

    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
    await disconnect("Claude");
    expect(repository.revokeConnectedApp).toHaveBeenCalledExactlyOnceWith(
      claude.clientId,
    );
    await waitFor(() =>
      expect(screen.queryByText("claude.ai")).not.toBeInTheDocument(),
    );
    expect(screen.getByText(t.unknownApp)).toBeInTheDocument();
  });

  test("says the app still has access when disconnecting it fails", async () => {
    register({
      revokeConnectedApp: vi.fn(async () => {
        throw new Error("offline");
      }),
    });
    render(<ConnectedAppsScreen />);
    await disconnect("Claude");
    expect(await screen.findByText(t.errorRevoking)).toBeInTheDocument();
    expect(screen.getByText("claude.ai")).toBeInTheDocument();
  });

  test("invites a first connection when there is none", async () => {
    register({ listConnectedApps: vi.fn(async () => []) });
    render(<ConnectedAppsScreen />);
    expect(await screen.findByText(t.emptyTitle)).toBeInTheDocument();
  });

  test("never passes a failed load off as having no apps", async () => {
    register({
      listConnectedApps: vi.fn(async () => {
        throw new Error("offline");
      }),
    });
    render(<ConnectedAppsScreen />);
    expect(await screen.findByText(t.errorLoading)).toBeInTheDocument();
    expect(screen.queryByText(t.emptyTitle)).not.toBeInTheDocument();
    expect(screen.queryByText(t.loading)).not.toBeInTheDocument();
  });
});
