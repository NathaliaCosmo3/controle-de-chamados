declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
  }
}
declare namespace Cloudflare {interface Env {SITE_BRIDGE_TOKEN?:string;SITE_PUBLIC_ORIGIN?:string;}}
