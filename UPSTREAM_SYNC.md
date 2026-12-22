# 上游同步台账

> 用途：记录从上游 `XCQ0607/lxserver` 选择性移植到音云的功能、对应提交/PR、音云实现与测试位置，避免重复评估和只移植半边。
>
> 上游基线：`7d41097`（`v2.2.2` 之后 74 个提交，2026-12-18）。
>
> 音云当前基线：`83a4086`（`fix/v2.0.1-source-failure-guard`，2026-12-21）；P0 工作分支：`feat/p0-subsonic-foundation`。
>
> 已确认策略：继续在音云 fork 上选择性移植；主要用户群是第三方 Subsonic 客户端；Web 播放器为辅；不恢复音云主动移除的能力（投屏、Subsonic 独立端口、播放器自定义路径/访问密码、本地音乐子目录管理入口、独立 Windows 客户端）。

## 状态说明

- `待处理`：已评估，尚未实现。
- `进行中`：当前分支正在实现。
- `已完成`：已在音云实现并有测试/文档。
- `按需`：不进入当前版本，等明确需求。
- `不移植`：与音云定位冲突或已主动移除。

## 台账

| 功能 | 上游依据 | 音云实现位置 | 状态 | 备注 |
| --- | --- | --- | --- | --- |
| 工程底座：清理 `player.isS2t`、文档、配置、CI | 本次 P0-0 | `src/common/`、`md/`、`.github/workflows/ci.yml` | 已完成 | API-0 路由抽象延后，不引入无调用代码 |
| Subsonic 用户存储：`subsonic.json` / `radioStations.json` | 上游 `subsonicStore.ts`、`radioStations.ts` | `src/server/subsonic/` | 已完成 | 原子写、按用户锁、播放历史上限 2000、队列 1000 |
| Subsonic 播放历史：`scrobble` / `getNowPlaying` / `reportPlayback` | 上游 `subsonic.ts` 的 handleScrobble 等 | `src/server/subsonic.ts` + `src/server/subsonic/store.ts` | 已完成 | 供缓存清理的“未播放优先”使用 |
| Subsonic 书签与播放队列 | 上游 `handleGetBookmarks`、`savePlayQueue`、`ByIndex` | `src/server/subsonic.ts` | 已完成 | 跨设备续播；在线歌曲需仍在缓存/库中才能解析出条目 |
| Subsonic 评分 `setRating` | 上游 `handleSetRating` | — | 已移除 | 2026-12-22 按用户要求移除评分 API/UI 和 `userRating` 返回 |
| Subsonic 电台 CRUD | 上游 `radioStations.ts` 与 `handleCreateInternetRadioStation` | `src/server/subsonic/radioStations.ts` | 已完成 | 目前合并用户自建电台；平台只读电台仍为空 |
| `search3` 在线歌手/专辑 | 上游 `fetchOnlineSearchArtists/Albums` | `src/server/subsonic.ts` | 已完成 | 使用现有 `extendSearch`；保留简繁输入归一化 |
| `getIndexes` / `getArtists` 拼音分组 | 上游 `getArtistIndexKey`、`handleGetIndexes` | `src/server/utils/artistIndex.ts` | 已完成 | `getIndexes` 改为歌手索引；本地目录仍可从 `getMusicDirectory` 根进入 |
| `getAlbumList` recent/frequent 语义 | 上游 `buildPlayedAlbums`、`readScrobbles` | `src/server/subsonic.ts` | 已完成 | 有播放历史时按专辑聚合；无历史时保留推荐兜底 |
| 本地/外部库星标 | 上游 `localState.starred` | `src/server/subsonic/store.ts` | 已完成 | 在线歌曲仍写 loveList；本地未绑定歌曲写 localState |
| OpenSubsonic 扩展声明 | 上游 `handleGetOpenSubsonicExtensions` | `src/server/subsonic.ts` | 已完成 | 声明 `formPost`、`songLyrics`、`playbackReport`、`indexBasedQueue` |
| 公开词库歌词兜底 | 上游 `extendedLyrics.ts`、`subsonic.publicLyricFallback` | `src/server/discover/extendedLyrics.ts` | 已完成 | LyricsPlus → LRCLIB → 国内 5 源；不做简繁转换 |
| 缓存生命周期 | 上游 `cacheCleanup.ts`、`cache.maxAgeDays`、`cache.unplayedMaxAgeDays` | `src/server/fileCache.ts` | 已完成 | 只作用于 `/cache`，容量统计口径同步改 |
| Subsonic ffmpeg 转码 | 上游 `utils/ffmpeg.ts`、`getTranscodeDecision/Stream` | 计划 `src/server/` | 待处理 | P1 |
| Subsonic 协议第二批 | 上游推荐/共享列表/默认列表等 | — | 按需 | P1，按客户端需求挑选 |
| WebDAV/备份/用户禁用 | 上游 v2.1.x 方向 | — | 按需 | P1-3 |
| 歌单同步下载/命名模板 | 上游 `syncDownloadTask.ts`、`cacheNamingPattern.ts` | — | 按需 | P2 |
| 可写自定义目录 / AutoLink | 上游 `customMusicManager.ts`、`autoLinkQueue.ts` | — | 按需 | P2；如 NAS 文件管理是刚需再提前 |
| 聚合显示 / 扩展搜索源 / MV | 上游 v2.2.x | — | 按需 | P2，Web 为主 |
| OpenList | 上游 `src/server/openlist/` | — | 按需 | P2 |
| 投屏、Subsonic 独立端口、播放器路径/密码、本地子目录管理 | 上游有对应能力 | — | 不移植 | 音云已主动移除或不打算恢复 |

## P0 实施记录

- 分支：`feat/p0-subsonic-foundation`（基于 `83a4086`）。
- 基线测试：145 通过；P0 完成后 152 通过（新增存储/电台、缓存清理、拼音索引测试）。
- P0-0：移除 `player.isS2t`，更新 API 文档、功能文档、发布说明、CI 和本台账；新增 `subsonic.publicLyricFallback`、`cache.maxAgeDays`、`cache.unplayedMaxAgeDays` 配置及管理端/播放器开关。
- P0-1：新增按用户 `subsonic.json` / `radioStations.json`；`scrobble`、`reportPlayback`、`getNowPlaying`、书签、播放队列（含 ByIndex）、电台 CRUD、在线歌手/专辑搜索、拼音索引、播放历史专辑列表、本地星标和扩展声明。`subsonic.json` / `radioStations.json` 已纳入账号快照；WebDAV 全量/增量按 dataPath 覆盖，无需额外名单。Web 播放器设置新增「记录」页，仅展示服务端播放历史；每条记录保存 `source/clientName/clientVersion`，服务端统一生成 `clientDisplayName`，统计按显示名分组；未知客户端显示原始名称，通用 `Subsonic` 显示为「未识别客户端」。听歌统计保留累计播放/不同歌曲和按客户端计数，不提供日历视图。2026-12-22 按用户要求移除评分 API/UI 和自动收藏设置；scrobble 写入按 10 秒窗口去重，修复箭头/音流一次播放出现多条记录的问题。播放链路补充 `error.cause.code` / `cause.message` 诊断日志。
- P0-2：移植零依赖 `zhConvert` 做搜索输入简繁变体；移植公开词库歌词兜底（LyricsPlus/LRCLIB/国内 SDK），不改变歌词原文，不引入 `opencc`。
- P0-3：缓存容量和按天清理只作用于 `/cache`；容量统计 `totalSize/fileCount` 只计算 `/cache`；`/music` 保留展示但不参与清理。
- 延后：API-0 统一路由/鉴权/响应抽象（现有三个命名空间已拆分，暂不引入无调用抽象）；Subsonic ffmpeg 转码、协议第二批、WebDAV 等按 P1/P2 继续。

## 移植约定

1. 每个功能先登记本表，再写实现；实现放 `services`/`subsonic`，不继续往 `server.ts` 堆路由。
2. 同时移植上游对应测试，并补音云适配测试；在当前基线先保证 `npm test` 全绿。
3. 接口路径按音云现有命名空间落位，不照搬上游 `/api/music/*`、`/api/user/*`。
4. 配置优先使用上游键名；音云已有键不改名。
5. 涉及用户数据的改动必须带迁移/备份说明，并确认 WebDAV/快照覆盖。
