import { getStore } from "@/operations/get-store";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";
import { SignOutButton } from "./sign-out-button";

export default async function HomePage() {
  const actor = await requireActingStaffMember();
  const store = await getStore(getDependencies(), actor);

  return (
    <main className="mx-auto flex max-w-2xl flex-col items-start gap-4 p-6">
      <p>{store.name}</p>
      <h1 className="text-3xl font-medium">Hello, {actor.name}</h1>
      <SignOutButton />
    </main>
  );
}
