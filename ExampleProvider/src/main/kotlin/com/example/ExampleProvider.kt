
package com.example

import com.lagradost.cloudstream3.*
import com.lagradost.cloudstream3.utils.*

class ExampleProvider : MainAPI() {

    override var mainUrl = "https://lvguodjj.com"

    override var name = "LVGuoDjj"

    override var lang = "zh"

    override val hasMainPage = true

    override val supportedTypes = setOf(
        TvType.TvSeries
    )

    override val mainPage = mainPageOf(
        "home" to "最新更新"
    )

    // Lấy danh sách phim
    override suspend fun getMainPage(
        page: Int,
        request: MainPageRequest
    ): HomePageResponse? {

        val document = app.get(mainUrl).document

        val movies = document.select(
            "article.HeidouViews_card__Nvcjj"
        ).mapNotNull { card ->

            val title = card.selectFirst(
                "a.HeidouViews_cardTitle__kul4"
            )?.text()?.trim().orEmpty()

            val href = card.selectFirst(
                "a.HeidouViews_poster__ekxo5"
            )?.attr("href")?.trim().orEmpty()

            if (title.isBlank() || href.isBlank()) {
                return@mapNotNull null
            }

            newTvSeriesSearchResponse(
                title,
                fixUrl(href),
                TvType.TvSeries
            )
        }

        return newHomePageResponse(
            request.name,
            movies,
            hasNext = false
        )
    }

    // Tìm kiếm: sẽ bổ sung sau khi xác định URL tìm kiếm
    override suspend fun search(
        query: String
    ): List<SearchResponse> {
        return emptyList()
    }
}
