import { DropdownMenu } from "radix-ui";
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  ChevronsUpDown,
  Database,
  LogOut,
  ShieldCheck,
  UserRound,
} from "lucide-react";

export const settingsTabs = [
  { title: "Profile", icon: UserRound },
  { title: "Security", icon: ShieldCheck },
  { title: "Storage & backup", icon: Database },
  { title: "Monitoring", icon: Activity },
] as const;
export type SettingsTab = (typeof settingsTabs)[number]["title"];

export function Avatar({ name }: { name: string }) {
  const words = name.trim().split(/\s+/);
  const initials = (words.length > 1 ? [words[0], words[words.length - 1]] : words)
    .map((word) => Array.from(word)[0])
    .join("")
    .toUpperCase();
  return (
    <span aria-hidden="true" className="avatar">
      {initials || "K"}
    </span>
  );
}

export function AccountMenu({
  name,
  open,
  logout,
}: {
  name: string;
  open: (tab: SettingsTab) => void;
  logout: () => void;
}) {
  return (
    <div className="profile">
      <DropdownMenu.Root>
        <DropdownMenu.Trigger className="account-trigger" aria-label="Account menu">
          <Avatar name={name} />
          <span className="min-w-0 grow">
            <strong className="truncate block">{name}</strong>
            <small className="block">Workspace owner</small>
          </span>
          <ChevronsUpDown />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            className="account-menu"
            side="top"
            align="start"
            sideOffset={8}
            collisionPadding={12}
            aria-label="Account options"
          >
            <DropdownMenu.Label>Account</DropdownMenu.Label>
            {settingsTabs.map(({ title, icon: Icon }) => (
              <DropdownMenu.Item key={title} onSelect={() => open(title)}>
                <Icon />
                {title === "Profile" ? "Profile & defaults" : title}
              </DropdownMenu.Item>
            ))}
            <DropdownMenu.Separator />
            <DropdownMenu.Item asChild>
              <a href="/docs" target="_blank" rel="noopener noreferrer">
                <BookOpen />
                Documentation
                <ArrowUpRight className="ml-auto" />
              </a>
            </DropdownMenu.Item>
            <DropdownMenu.Item className="account-logout" title="Sign out" onSelect={logout}>
              <LogOut />
              Sign out
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );
}
