import { signRequest } from './utils'

const MAX_RETRY = 5

const getSearchId = () => {
    let guid = ''
    for (let i = 0; i < 32; i++) guid += Math.floor(Math.random() * 16).toString(16)
    return guid.toUpperCase() + String(Math.floor(Math.random() * 100000)).padStart(5, '0')
}

/**
 * 使用带 zzcSign 签名的 musics.fcg 接口发起搜索，避免无签名 musicu.fcg 触发 req.code=2001 风控返回空列表
 * @param {string} str 搜索关键词
 * @param {number} searchType 1: 歌手, 2: 专辑
 * @param {number} resultNum 每页数量
 * @param {number} pageNum 页码
 * @param {number} retryNum 重试次数
 */
const searchWithSign = async (str, searchType, resultNum, pageNum, retryNum = 0) => {
    if (retryNum > MAX_RETRY) throw new Error(`TX extend search failed (type=${searchType}): max retries exceeded`)

    const { body } = await signRequest({
        comm: {
            _channelid: '0',
            _os_version: '6.2.9200-2',
            ct: '19',
            cv: '2151',
            guid: '1F70E520B2EAA7D25E11760783C53CA9',
            patch: '118',
            psrf_access_token_expiresAt: 0,
            psrf_qqaccess_token: '',
            psrf_qqopenid: '',
            psrf_qqunionid: '',
            tmeAppID: 'qqmusic',
            tmeLoginType: 0,
            uin: '0',
            wid: '7223299733393904640',
        },
        'music.search.SearchCgiService': {
            module: 'music.search.SearchCgiService',
            method: 'DoSearchForQQMusicDesktop',
            param: {
                grp: 1,
                num_per_page: resultNum,
                page_num: pageNum,
                query: str,
                remoteplace: 'txt.newclient.top',
                search_type: searchType,
                searchid: getSearchId(),
            },
        },
    })

    const req = body?.['music.search.SearchCgiService'] ?? body?.req
    if (!req || body?.code !== 0 || req.code !== 0) {
        return searchWithSign(str, searchType, resultNum, pageNum, retryNum + 1)
    }

    return req.data
}

export const handleSingerResult = (rawList) => {
    if (!Array.isArray(rawList) || !rawList.length) return []
    return rawList.map(item => {
        const mid = item.singerMID || item.mid || ''
        return {
            id: mid,
            mid,
            name: item.singerName || item.name || '',
            picUrl: item.singerPic || item.iconurl || (mid ? `https://y.gtimg.cn/music/photo_new/T001R300x300M000${mid}.jpg` : ''),
            albumSize: item.albumNum || 0,
            source: 'tx',
        }
    })
}

export const handleAlbumResult = (rawList) => {
    if (!Array.isArray(rawList) || !rawList.length) return []
    return rawList.map(item => {
        const mid = item.albumMID || item.albummid || item.mid || ''
        const singerName = item.singerName || (item.singer_list && item.singer_list[0] && item.singer_list[0].name) || (typeof item.singer === 'string' ? item.singer : item.singer && item.singer[0] && item.singer[0].name) || ''
        const singerId = item.singer_id || item.singerMID || (item.singer_list && item.singer_list[0] && item.singer_list[0].mid) || (item.singer && item.singer[0] && item.singer[0].mid) || (item.singerID ? String(item.singerID) : '')
        return {
            id: mid,
            mid,
            name: item.albumName || item.name || '',
            picUrl: item.pic || (mid ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${mid}.jpg` : ''),
            artistName: singerName,
            artistId: singerId,
            size: item.song_count || item.songNum || item.song_num || 0,
            publishTime: item.publicTime || item.pubTime || item.publish_date || '',
            source: 'tx',
        }
    })
}

export const parseSearchResponse = (data, type) => {
    const section = data?.body?.[type]
    const rawList = Array.isArray(section?.list) ? section.list : []
    const list = type === 'singer' ? handleSingerResult(rawList) : handleAlbumResult(rawList)
    const parsedTotal = Number(data?.meta?.sum ?? section?.total)
    const total = Number.isFinite(parsedTotal) ? Math.max(parsedTotal, list.length) : list.length
    return { list, total }
}

export default {
    /**
     * 搜索歌手
     * @param {string} str 搜索关键词
     * @param {number} page 页码
     * @param {number} limit 每页数量
     */
    async searchSinger(str, page = 1, limit = 20) {
        const data = await searchWithSign(str, 1, limit, page)
        const { list, total } = parseSearchResponse(data, 'singer')
        return {
            list,
            total,
            allPage: Math.ceil(total / limit),
            limit,
            source: 'tx',
        }
    },

    /**
     * 搜索专辑
     * @param {string} str 搜索关键词
     * @param {number} page 页码
     * @param {number} limit 每页数量
     */
    async searchAlbum(str, page = 1, limit = 20) {
        const data = await searchWithSign(str, 2, limit, page)
        const { list, total } = parseSearchResponse(data, 'album')
        return {
            list,
            total,
            allPage: Math.ceil(total / limit),
            limit,
            source: 'tx',
        }
    },

    handleSingerResult,
    handleAlbumResult,
    parseSearchResponse,
}