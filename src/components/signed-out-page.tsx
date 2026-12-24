/** The frame of a page for people who are not signed in: one narrow column, centered. */
export function SignedOutPage({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 p-3">
      {children}
    </main>
  );
}
