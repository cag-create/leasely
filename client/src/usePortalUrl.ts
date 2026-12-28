import { useQuery } from "@tanstack/react-query";
import { portalUrl } from "@shared/sites";

export function usePortalUrl() {
  const { data } = useQuery({
    queryKey: ["portal-hosts-ready"],
    queryFn: async () => {
      const response = await fetch("/api/portal-hosts", {credentials:"omit"});
      return response.ok && (await response.json()).ready === true;
    },
    staleTime: 60000,
    refetchInterval: 300000,
    retry: false,
  });
  return (slug:string) => portalUrl(slug, data === true);
}
