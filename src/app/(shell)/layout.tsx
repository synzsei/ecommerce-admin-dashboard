import { StoreLogo } from "@/components/store-logo";
import { getStore } from "@/operations/get-store";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";
import { readAppearance } from "../read-appearance";
import { AppearanceProvider } from "./appearance-provider";
import { Rail } from "./rail";

/** The frame around every page of the dashboard. Sign-in, Invitations and unknown addresses go without it. */
export default async function ShellLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireActingStaffMember();
  const store = await getStore(getDependencies(), actor);

  return (
    <AppearanceProvider saved={await readAppearance()}>
      <a
        href="#content"
        className="surface-ink sr-only z-30 rounded-control focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:px-5 focus:py-3 md:focus:left-28"
      >
        Skip to content
      </a>
      <Rail store={store} actor={actor} />
      <main
        id="content"
        tabIndex={-1}
        className="mx-auto flex max-w-7xl flex-col gap-8 px-3 pt-8 pb-28 focus:outline-none md:pt-12 md:pr-6 md:pb-8 md:pl-28"
      >
        <p className="-mb-4 flex min-w-0 items-center gap-3 font-medium">
          {store.logo && (
            // On wider screens it is in the rail.
            <span className="md:hidden">
              <StoreLogo logo={store.logo} />
            </span>
          )}
          <span className="min-w-0 wrap-anywhere">{store.name}</span>
        </p>
        {children}
      </main>
    </AppearanceProvider>
  );
}
