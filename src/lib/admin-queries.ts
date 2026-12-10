import { queryOptions } from "@tanstack/react-query";

import { getAdminAccess, getAdminMessages, getAdminOverview, getAdminTeam, getAdminWedding, getAdminWeddings } from "./admin.functions";

export const adminAccessQuery = queryOptions({
  queryKey: ["admin-access"],
  queryFn: () => getAdminAccess(),
});

export const adminOverviewQuery = queryOptions({
  queryKey: ["admin", "overview"],
  queryFn: () => getAdminOverview(),
});

export interface AdminWeddingFilters {
  search: string;
  status: "all" | "published" | "draft";
  page: number;
}

export const adminWeddingsQuery = (filters: AdminWeddingFilters) =>
  queryOptions({
    queryKey: ["admin", "weddings", filters],
    queryFn: () => getAdminWeddings({ data: filters }),
  });

export const adminWeddingQuery = (weddingId: string) =>
  queryOptions({
    queryKey: ["admin", "wedding", weddingId],
    queryFn: () => getAdminWedding({ data: { weddingId } }),
  });

export interface AdminMessageFilters {
  search: string;
  kind: "all" | "save_the_date" | "invitation" | "update";
  page: number;
}

export const adminMessagesQuery = (filters: AdminMessageFilters) =>
  queryOptions({
    queryKey: ["admin", "messages", filters],
    queryFn: () => getAdminMessages({ data: filters }),
  });

export const adminTeamQuery = queryOptions({
  queryKey: ["admin", "team"],
  queryFn: () => getAdminTeam(),
});
