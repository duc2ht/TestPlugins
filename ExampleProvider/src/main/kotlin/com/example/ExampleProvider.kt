package com.example

import com.lagradost.cloudstream3.*
import com.lagradost.cloudstream3.utils.*
import org.jsoup.nodes.Element

class LvguoProvider : MainAPI() {
    override var mainUrl = "https://lvguodjj.com"
    override var name = "黑豆短剧"
    override val hasMainPage = true
    override var lang = "zh"
    override val supportedTypes = setOf(TvType.TvSeries)

    override val mainPage = mainPageOf(
        "" to "Trang chủ",
        "/tag/doushi/" to "都市",
        "/tag/mogai/" to "魔改",
        "/tag/jinji-luanlun/" to "禁忌"
    )

    override suspend fun getMainPage(page: Int, request: MainPageRequest): HomePageResponse {
        val url = if (request.data.isBlank()) mainUrl else "$mainUrl${request.data}"
        val doc = app.get(url).document

        val items = doc.select("a[href*='/series/details/']").mapNotNull { it.toSearchResult() }
            .distinctBy { it.url }

        return newHomePageResponse(request.name, items, hasNext = false)
    }

    override suspend fun search(query: String): List<SearchResponse> {
        val doc = app.get("$mainUrl/search/?q=$query").document
        return doc.select("a[href*='/series/details/']").mapNotNull { it.toSearchResult() }
            .distinctBy { it.url }
    }

    override suspend fun load(url: String): LoadResponse? {
        val doc = app.get(url).document
        val title = doc.selectFirst("h1, .HeidouViews_cardTitle___kul4, title")?.text()?.substringBefore(" 在线观看")?.trim()
            ?: url.substringAfterLast("/").substringBefore("-tb")

        val plot = doc.selectFirst("p, .synopsis, .description")?.text()

        val episodeCount = doc.select("button, a, span, .HeidouViews_status__D001C").mapNotNull { el ->
            el.text().replace("全", "").replace("集", "").toIntOrNull()
        }.maxOrNull() ?: 1

        val seriesId = url.substringAfter("/series/details/").substringBefore("-tb.html")

        val episodes = (1..episodeCount).map { ep ->
            newEpisode("$seriesId|$ep") {
                name = "Tập $ep"
                episode = ep
            }
        }

        return newTvSeriesLoadResponse(title, url, TvType.TvSeries, episodes) {
            this.plot = plot
            this.tags = doc.select("a[href*='/tag/']").map { it.text() }
        }
    }

    override suspend fun loadLinks(
        data: String,
        isCasting: Boolean,
        subtitleCallback: (SubtitleFile) -> Unit,
        callback: (ExtractorLink) -> Unit
    ): Boolean {
        val parts = data.split("|")
        if (parts.size < 2) return false
        val seriesId = parts[0]
        val ep = parts[1]

        val m3u8 = "https://heidoudjj.com/play/$seriesId/$ep.m3u8"

        callback.invoke(
            newExtractorLink(
                source = name,
                name = "$name - Tập $ep",
                url = m3u8,
                type = ExtractorLinkType.M3U8
            ) {
                this.referer = mainUrl
                this.quality = Qualities.Unknown.value
            }
        )
        return true
    }

    private fun Element.toSearchResult(): SearchResponse? {
        val href = absUrl("href")
        if (!href.contains("/series/details/")) return null

        val title = selectFirst(".HeidouViews_cardTitle___kul4, a")?.text()?.trim()
            ?: text().lines().firstOrNull { it.isNotBlank() && !it.contains("热度") && !it.contains("集") }?.trim()
            ?: return null

        return newTvSeriesSearchResponse(title, href, TvType.TvSeries)
    }
}
