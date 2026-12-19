import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { Brand } from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { useSignedIn } from "@/hooks/use-signed-in";
import { adminAccessQuery } from "@/lib/admin-queries";

export function SiteHeader() {
  const signedIn = useSignedIn();
  const { data: adminAccess } = useQuery({ ...adminAccessQuery, enabled: signedIn === true });
  const isAdmin = adminAccess?.isAdmin === true;
  return (
    <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
        <Link to="/" aria-label="Nupitals home">
          <Brand />
        </Link>
        <nav className="flex items-center gap-1 sm:gap-2">
          <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
            <Link to="/designs">Designs</Link>
          </Button>
          <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
            <Link to="/pricing">What’s free</Link>
          </Button>
          {signedIn ? (
            <Button asChild size="sm">
              {isAdmin ? <Link to="/admin">Owner admin</Link> : <Link to="/dashboard">My wedding</Link>}
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm">
                <Link to="/auth">Sign in</Link>
              </Button>
              <Button asChild size="sm">
                <Link to="/auth" search={{ mode: "signup" }}>
                  Get started
                </Link>
              </Button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-8 text-sm text-muted-foreground sm:flex-row">
        <Brand />
        <nav className="flex gap-5">
          <Link to="/designs" className="hover:text-foreground">
            Designs
          </Link>
          <Link to="/pricing" className="hover:text-foreground">
            What’s free
          </Link>
          <Link to="/auth" className="hover:text-foreground">
            Sign in
          </Link>
        </nav>
      </div>
    </footer>
  );
}
