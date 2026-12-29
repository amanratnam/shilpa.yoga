import SiteLayout from "@/app/(site)/layout";
import NotFound from "@/app/(site)/not-found";

/** Addresses that match no route at all still get the site around them. */
export default function RootNotFound() {
  return (
    <SiteLayout>
      <NotFound />
    </SiteLayout>
  );
}
