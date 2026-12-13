import PageLoading from "@learn/components/loading/PageLoading";

/** Shown at once while this route's server work runs; see PageLoading. */
export default function Loading() {
  return <PageLoading cards={4} />;
}