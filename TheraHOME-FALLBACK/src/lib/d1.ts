import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export async function layEnv() {
  const { env } = await getCloudflareContext({ async: true });
  return env;
}

export async function db() {
  return (await layEnv()).DB;
}
