package com.visualcorp.letopremote

import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat
import androidx.recyclerview.widget.DiffUtil
import androidx.recyclerview.widget.ListAdapter
import androidx.recyclerview.widget.RecyclerView
import java.util.Locale

sealed class ArtQueueRow {
    abstract val stableId: String

    data class Header(val title: String, val count: Int) : ArtQueueRow() {
        override val stableId: String = "hdr:$title"
    }

    data class ItemCard(val item: ArtQueueItem) : ArtQueueRow() {
        override val stableId: String = "item:${item.id.ifBlank { item.fileKey }}"
    }

    data class IconPair(val left: ArtQueueItem, val right: ArtQueueItem?) : ArtQueueRow() {
        override val stableId: String = "pair:${left.id.ifBlank { left.fileKey }}:${right?.id.orEmpty()}"
    }
}

class ArtQueueAdapter(
    private val configStore: ConfigStore,
    private val onClickItem: (ArtQueueItem) -> Unit,
    private val onApproveItem: (ArtQueueItem) -> Unit,
    private val onReturnItem: (ArtQueueItem) -> Unit,
) : ListAdapter<ArtQueueRow, RecyclerView.ViewHolder>(DIFF) {

    var viewMode: String = "cards"

    override fun getItemViewType(position: Int): Int = when (getItem(position)) {
        is ArtQueueRow.Header -> TYPE_HEADER
        is ArtQueueRow.IconPair -> TYPE_ICON_PAIR
        is ArtQueueRow.ItemCard -> TYPE_CARD
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): RecyclerView.ViewHolder {
        val ctx = parent.context
        return when (viewType) {
            TYPE_HEADER -> {
                val tv = TextView(ctx).apply {
                    layoutParams = RecyclerView.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT
                    )
                    textSize = 13f
                    setTypeface(null, Typeface.BOLD)
                    val dp = ctx.resources.displayMetrics.density
                    setPadding(0, (10 * dp).toInt(), 0, (4 * dp).toInt())
                }
                HeaderVH(tv)
            }
            TYPE_ICON_PAIR -> {
                val row = LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL
                    layoutParams = RecyclerView.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT
                    ).apply { bottomMargin = (8 * ctx.resources.displayMetrics.density).toInt() }
                }
                IconPairVH(row)
            }
            else -> {
                val dp = ctx.resources.displayMetrics.density
                val card = LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = Gravity.CENTER_VERTICAL
                    layoutParams = RecyclerView.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT
                    ).apply { bottomMargin = (8 * dp).toInt() }
                    setPadding((10 * dp).toInt(), (10 * dp).toInt(), (10 * dp).toInt(), (10 * dp).toInt())
                }
                CardVH(card)
            }
        }
    }

    override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) {
        when (val row = getItem(position)) {
            is ArtQueueRow.Header -> (holder as HeaderVH).bind(row)
            is ArtQueueRow.ItemCard -> (holder as CardVH).bind(row.item)
            is ArtQueueRow.IconPair -> (holder as IconPairVH).bind(row.left, row.right)
        }
    }

    /**
     * Inflates every row directly into a plain LinearLayout (no RecyclerView measuring).
     * Used inside the tab ScrollView so that ALL paginated cards are always visible.
     */
    fun inflateRowsInto(parent: ViewGroup, rows: List<ArtQueueRow>) {
        parent.removeAllViews()
        for (row in rows) {
            val type = when (row) {
                is ArtQueueRow.Header -> TYPE_HEADER
                is ArtQueueRow.IconPair -> TYPE_ICON_PAIR
                is ArtQueueRow.ItemCard -> TYPE_CARD
            }
            val holder = onCreateViewHolder(parent, type)
            when (row) {
                is ArtQueueRow.Header -> (holder as HeaderVH).bind(row)
                is ArtQueueRow.ItemCard -> (holder as CardVH).bind(row.item)
                is ArtQueueRow.IconPair -> (holder as IconPairVH).bind(row.left, row.right)
            }
            val lp = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            )
            val src = holder.itemView.layoutParams as? ViewGroup.MarginLayoutParams
            if (src != null) lp.setMargins(src.leftMargin, src.topMargin, src.rightMargin, src.bottomMargin)
            parent.addView(holder.itemView, lp)
        }
    }

    fun getItemAtForSwipe(position: Int): ArtQueueItem? {
        if (position < 0 || position >= itemCount) return null
        return (getItem(position) as? ArtQueueRow.ItemCard)?.item
    }

    inner class HeaderVH(private val tv: TextView) : RecyclerView.ViewHolder(tv) {
        fun bind(row: ArtQueueRow.Header) {
            tv.text = "${row.title} (${row.count})"
            tv.setTextColor(ContextCompat.getColor(tv.context, R.color.brand_cyan_soft))
        }
    }

    inner class CardVH(private val card: LinearLayout) : RecyclerView.ViewHolder(card) {
        private val ctx = card.context
        private val dp = ctx.resources.displayMetrics.density
        private val iv = ImageView(ctx).apply {
            val sz = (66 * dp).toInt()
            layoutParams = LinearLayout.LayoutParams(sz, sz).apply { marginEnd = (10 * dp).toInt() }
            scaleType = ImageView.ScaleType.CENTER_CROP
            background = GradientDrawable().apply {
                cornerRadius = 10 * dp
                setColor(ContextCompat.getColor(ctx, R.color.bg_card_subtle))
            }
            clipToOutline = true
        }
        private val tvTitle = TextView(ctx).apply {
            textSize = 13.5f
            setTypeface(null, Typeface.BOLD)
            maxLines = 2
            ellipsize = TextUtils.TruncateAt.END
        }
        private val tvMeta = TextView(ctx).apply {
            textSize = 11.5f
            maxLines = 2
            ellipsize = TextUtils.TruncateAt.END
        }
        private val tvBadges = TextView(ctx).apply {
            textSize = 10.5f
            setTypeface(null, Typeface.BOLD)
        }
        private val tvNotes = TextView(ctx).apply {
            textSize = 10.5f
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }

        init {
            val col = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            }
            col.addView(tvTitle)
            col.addView(tvMeta)
            col.addView(tvBadges)
            col.addView(tvNotes)
            card.addView(iv)
            card.addView(col)
        }

        fun bind(item: ArtQueueItem) {
            val sla = item.deliverySla()
            val textPrimary = ContextCompat.getColor(ctx, R.color.text_primary)
            val textSecondary = ContextCompat.getColor(ctx, R.color.text_secondary)
            val cardBg = ContextCompat.getColor(ctx, R.color.bg_card)
            val strokeColor = when {
                sla?.level == "overdue" -> ContextCompat.getColor(ctx, R.color.brand_red)
                sla?.level == "critical" -> ContextCompat.getColor(ctx, R.color.brand_amber)
                item.reviewStatus == "approved" -> ContextCompat.getColor(ctx, R.color.brand_green)
                item.reviewStatus == "rejected" -> ContextCompat.getColor(ctx, R.color.brand_red)
                item.isUrgent -> ContextCompat.getColor(ctx, R.color.brand_amber)
                else -> ContextCompat.getColor(ctx, R.color.bg_card_border)
            }
            card.background = GradientDrawable().apply {
                cornerRadius = 14 * dp
                setColor(cardBg)
                setStroke((1.2f * dp).toInt().coerceAtLeast(1), strokeColor)
            }

            tvTitle.text = item.jobTitle.ifBlank { item.fileName }
            tvTitle.setTextColor(textPrimary)

            val dims = if (item.widthCm != null && item.heightCm != null) "${item.widthCm}×${item.heightCm} cm" else ""
            val sqmStr = if (item.estimatedSqm() > 0.0) "${String.format(Locale.US, "%.2f", item.estimatedSqm())} m²" else ""
            tvMeta.text = listOfNotNull(
                item.materialLabel.ifBlank { item.materialCode.ifBlank { null } },
                "${item.copies}V",
                dims.ifBlank { null },
                sqmStr.ifBlank { null },
                item.advisorName.takeIf { it.isNotBlank() }?.let { "Asesor: $it" }
            ).joinToString(" · ")
            tvMeta.setTextColor(textSecondary)

            val badges = mutableListOf<String>()
            if (item.isPrinted()) badges.add("Impreso")
            else if (item.isUrgent) badges.add("URGENTE")
            sla?.let { badges.add(it.label) }
            when (item.reviewStatus) {
                "approved" -> badges.add("Aprobado")
                "rejected" -> badges.add("Devuelto")
            }
            if (item.preflightWarnings.isNotEmpty()) badges.add("Preflight (${item.preflightWarnings.size})")
            if (!item.isPrinted() && item.waitingMinutes() >= 120L) badges.add("Espera ${item.waitingLabel()}")

            if (badges.isNotEmpty()) {
                tvBadges.visibility = View.VISIBLE
                tvBadges.text = badges.joinToString(" · ")
                tvBadges.setTextColor(
                    when {
                        sla?.level == "overdue" || item.reviewStatus == "rejected" -> ContextCompat.getColor(ctx, R.color.pill_red_text)
                        sla?.level == "critical" || item.isUrgent || item.preflightWarnings.isNotEmpty() -> ContextCompat.getColor(ctx, R.color.pill_amber_text)
                        item.reviewStatus == "approved" || item.isPrinted() -> ContextCompat.getColor(ctx, R.color.pill_connected_text)
                        else -> ContextCompat.getColor(ctx, R.color.pill_cyan_text)
                    }
                )
            } else {
                tvBadges.visibility = View.GONE
            }

            val latestNote = item.reviewNotes.lastOrNull()
            if (latestNote != null) {
                tvNotes.visibility = View.VISIBLE
                tvNotes.text = "${latestNote.author}: ${latestNote.text}"
                tvNotes.setTextColor(ContextCompat.getColor(ctx, R.color.brand_cyan_soft))
            } else {
                tvNotes.visibility = View.GONE
            }

            iv.setImageDrawable(null)
            iv.tag = item.thumbPath
            if (item.thumbPath.isNotBlank()) {
                val cached = ArtQueueClient.getCachedThumbnail(item.thumbPath)
                if (cached != null) {
                    iv.setImageBitmap(cached)
                } else {
                    ArtQueueClient.loadThumbnail(configStore, item.thumbPath) { bmp ->
                        if (bmp != null && iv.tag == item.thumbPath) {
                            iv.setImageBitmap(bmp)
                        }
                    }
                }
            }

            card.setOnClickListener { onClickItem(item) }
            card.setOnLongClickListener {
                onReturnItem(item)
                true
            }
        }
    }

    inner class IconPairVH(private val row: LinearLayout) : RecyclerView.ViewHolder(row) {
        private val ctx = row.context
        private val dp = ctx.resources.displayMetrics.density

        fun bind(left: ArtQueueItem, right: ArtQueueItem?) {
            row.removeAllViews()
            row.addView(buildTile(left, addEndMargin = true))
            if (right != null) {
                row.addView(buildTile(right, addEndMargin = false))
            } else {
                row.addView(View(ctx).apply {
                    layoutParams = LinearLayout.LayoutParams(0, 1, 1f)
                })
            }
        }

        private fun buildTile(item: ArtQueueItem, addEndMargin: Boolean): View {
            val tile = LinearLayout(ctx).apply {
                orientation = LinearLayout.VERTICAL
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                    if (addEndMargin) marginEnd = (8 * dp).toInt()
                }
                setPadding((8 * dp).toInt(), (8 * dp).toInt(), (8 * dp).toInt(), (8 * dp).toInt())
                background = GradientDrawable().apply {
                    cornerRadius = 14 * dp
                    setColor(ContextCompat.getColor(ctx, R.color.bg_card))
                    setStroke((1 * dp).toInt().coerceAtLeast(1), ContextCompat.getColor(ctx, R.color.bg_card_border))
                }
                setOnClickListener { onClickItem(item) }
            }
            val iv = ImageView(ctx).apply {
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, (116 * dp).toInt())
                scaleType = ImageView.ScaleType.CENTER_CROP
                background = GradientDrawable().apply {
                    cornerRadius = 10 * dp
                    setColor(ContextCompat.getColor(ctx, R.color.bg_card_subtle))
                }
                clipToOutline = true
                tag = item.thumbPath
            }
            if (item.thumbPath.isNotBlank()) {
                val cached = ArtQueueClient.getCachedThumbnail(item.thumbPath)
                if (cached != null) {
                    iv.setImageBitmap(cached)
                } else {
                    ArtQueueClient.loadThumbnail(configStore, item.thumbPath) { bmp ->
                        if (bmp != null && iv.tag == item.thumbPath) iv.setImageBitmap(bmp)
                    }
                }
            }
            val title = TextView(ctx).apply {
                text = item.jobTitle.ifBlank { item.fileName }
                setTextColor(ContextCompat.getColor(ctx, R.color.text_primary))
                textSize = 11.5f
                setTypeface(null, Typeface.BOLD)
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
                setPadding(0, (6 * dp).toInt(), 0, 0)
            }
            val sub = TextView(ctx).apply {
                val slaTxt = item.deliverySla()?.let { " · ${it.label}" }.orEmpty()
                text = "${item.copies}V · ${String.format(Locale.US, "%.2f", item.estimatedSqm())} m²$slaTxt"
                setTextColor(ContextCompat.getColor(ctx, R.color.text_secondary))
                textSize = 10f
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
            }
            tile.addView(iv)
            tile.addView(title)
            tile.addView(sub)
            return tile
        }
    }

    companion object {
        private const val TYPE_HEADER = 0
        private const val TYPE_CARD = 1
        private const val TYPE_ICON_PAIR = 2

        private val DIFF = object : DiffUtil.ItemCallback<ArtQueueRow>() {
            override fun areItemsTheSame(oldItem: ArtQueueRow, newItem: ArtQueueRow): Boolean =
                oldItem.stableId == newItem.stableId

            override fun areContentsTheSame(oldItem: ArtQueueRow, newItem: ArtQueueRow): Boolean =
                oldItem == newItem
        }
    }
}
