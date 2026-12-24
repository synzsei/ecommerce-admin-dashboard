import { TabPills } from "@/components/tab-pills";

export function DashboardTabs() {
  return (
    <TabPills
      label="Dashboard views"
      tabs={[
        { href: "/", label: "Overview" },
        { href: "/profile", label: "Your profile" },
        { href: "/appearance", label: "Appearance" },
        { href: "/roles", label: "Roles" },
      ]}
    />
  );
}
