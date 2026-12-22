# 音云 API v1

`/api` 是音云的公开 REST/JSON API（v1），面向原生客户端、第三方客户端和脚本。它与服务端版本相互独立，但 `v2.0.0` 已经把原 `/api/v1` 前缀统一迁移到 `/api`，**不再保留 `/api/v1` 别名**。

Web 播放器和管理后台的接口位于 `/api/player/*` 与 `/api/admin/*`，属于同源内部接口，不是第三方公开契约；Subsonic 客户端使用 `/rest/*`。三类接口的用途和鉴权互不相同，第三方集成请使用 `/api` 与 `/rest`。

## 原生客户端接口

- `GET /api/capabilities`
- `GET /api/openapi.json`
- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `GET /api/auth/me`
- `GET|PUT /api/sync/snapshot`
- `GET /api/library/tracks`
- `GET /api/library/tracks/{id}/stream`
- `GET /api/library/tracks/{id}/cover`
- `GET /api/search`
- `GET /api/leaderboards`
- `GET /api/artists/{id}`
- `GET /api/albums/{id}`
- `POST /api/tracks/resolve`
- `POST /api/lyrics`
- `GET|POST /api/playlists`
- `GET|POST /api/downloads`
- `GET|POST /api/replacement`
- `GET /api/sources`
- `GET|POST /api/shares`
- `GET /api/events`

除登录和能力发现外，原生接口使用：

```http
Authorization: Bearer <accessToken>
```

媒体流接口还支持短有效期的 media Token；具体以 `/api/capabilities` 与 OpenAPI 为准。

## Web 与管理接口

- 管理后台：`/api/admin/<path>`，例如 `GET /api/admin/status`。
- Web 播放器音乐接口：`/api/player/music/<path>`。
- Web 播放器用户与设置接口：`/api/player/user/<path>`。
- Web 播放器自定义音源接口：`/api/player/custom-source/<path>`。
- 音源更新：`POST /api/player/custom-source/check-update` 检查远程脚本，`POST /api/player/custom-source/update` 校验后备份并原位更新。
- Subsonic：`/rest/<path>`（路径可在管理后台配置）。

检查音源更新请求使用 `{ sourceId, sourceUrl?, allowUnsafeVM? }`。未提供 `sourceUrl` 时，服务端自动使用已保存的远程地址、音源运行时的更新链接和脚本声明的 `@updateUrl` / `@downloadUrl`；支持直接脚本及含下载链接的 JSON 更新信息，相对链接按更新接口地址解析。明确返回“已是最新版本”时，响应为 `available: false`。

只有确实没有可识别的地址时，响应才包含 `needsSourceUrl: true`，不能据此认为音源已经是最新版本。客户端此时可通过 `sourceUrl` 提供 HTTP/HTTPS 脚本下载地址或更新接口地址；新地址通过脚本及身份校验后保存，检查本身不会替换脚本。共享只读音源只能由所有者配置地址和更新。

## 版本与迁移

- `/api` 代表公开 API v1；未来如需要破坏性变更，新增 `/api/v2` 并行，不移动 v1 路径。
- `/api/v1/*` 已在 `v2.0.0` 移除；旧客户端、脚本和反向代理需要把基础路径改为 `/api`。
- `/api/health` 保持不变，供 NAS、Docker 和反向代理做健康检查。
- Subsonic `/rest` 保持不变。
- 旧版 `v1.4.0` 的 `/api/v1` 迁移说明已过时，当前迁移步骤见 [API v1 迁移说明](api-v1-migration.md)。

本次迁移不改变持久化目录结构。部署前仍建议备份 `/server/data`、`/server/cache`、`/server/music` 和 `/server/logs`。
