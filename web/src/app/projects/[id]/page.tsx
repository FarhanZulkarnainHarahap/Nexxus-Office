import { Suspense } from "react";
import Client from "./client";

/** Route params are read client-side; Suspense keeps the static shell prerenderable (cacheComponents). */
export default function Page() {
  return (
    <Suspense fallback={null}>
      <Client />
    </Suspense>
  );
}
