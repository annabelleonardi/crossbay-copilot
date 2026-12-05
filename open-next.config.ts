// OpenNext Cloudflare 适配器配置。
// 本应用为全动态（无 ISR / 无图片优化），使用默认内存缓存即可，无需 R2 增量缓存。
import { defineCloudflareConfig } from "@opennextjs/cloudflare";

export default defineCloudflareConfig({});
