package com.visualcorp.letopremote

import android.content.Context
import android.graphics.Matrix
import android.graphics.PointF
import android.util.AttributeSet
import android.view.GestureDetector
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import androidx.appcompat.widget.AppCompatImageView
import kotlin.math.max
import kotlin.math.min

class ZoomableImageView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
    defStyleAttr: Int = 0
) : AppCompatImageView(context, attrs, defStyleAttr) {

    private val matrixValues = FloatArray(9)
    private val imgMatrix = Matrix()
    private var currentScale = 1f
    private val minScale = 1f
    private val maxScale = 4f
    private val doubleTapScale = 2.5f

    private var lastTouch = PointF()
    private var isDragging = false

    private val scaleDetector = ScaleGestureDetector(
        context,
        object : ScaleGestureDetector.SimpleOnScaleGestureListener() {
            override fun onScale(detector: ScaleGestureDetector): Boolean {
                val factor = detector.scaleFactor
                val target = (currentScale * factor).coerceIn(minScale, maxScale)
                val adjustedFactor = if (currentScale != 0f) target / currentScale else 1f
                currentScale = target
                imgMatrix.postScale(adjustedFactor, adjustedFactor, detector.focusX, detector.focusY)
                clampMatrix()
                imageMatrix = imgMatrix
                return true
            }
        }
    )

    private val gestureDetector = GestureDetector(
        context,
        object : GestureDetector.SimpleOnGestureListener() {
            override fun onDoubleTap(e: MotionEvent): Boolean {
                if (currentScale > 1.2f) {
                    resetZoom()
                } else {
                    val factor = doubleTapScale / currentScale
                    currentScale = doubleTapScale
                    imgMatrix.postScale(factor, factor, e.x, e.y)
                    clampMatrix()
                    imageMatrix = imgMatrix
                }
                return true
            }
        }
    )

    init {
        scaleType = ScaleType.MATRIX
        imageMatrix = imgMatrix
    }

    override fun setImageBitmap(bm: android.graphics.Bitmap?) {
        super.setImageBitmap(bm)
        post { fitToView() }
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        if (w > 0 && h > 0) fitToView()
    }

    fun resetZoom() {
        currentScale = 1f
        fitToView()
    }

    private fun fitToView() {
        val d = drawable ?: return
        val vw = width.toFloat()
        val vh = height.toFloat()
        val dw = d.intrinsicWidth.toFloat()
        val dh = d.intrinsicHeight.toFloat()
        if (vw <= 0f || vh <= 0f || dw <= 0f || dh <= 0f) return

        val scale = min(vw / dw, vh / dh)
        val dx = (vw - dw * scale) / 2f
        val dy = (vh - dh * scale) / 2f
        imgMatrix.reset()
        imgMatrix.postScale(scale, scale)
        imgMatrix.postTranslate(dx, dy)
        currentScale = 1f
        imageMatrix = imgMatrix
    }

    private fun clampMatrix() {
        val d = drawable ?: return
        imgMatrix.getValues(matrixValues)
        val scaleX = matrixValues[Matrix.MSCALE_X]
        val scaleY = matrixValues[Matrix.MSCALE_Y]
        val contentW = d.intrinsicWidth * scaleX
        val contentH = d.intrinsicHeight * scaleY
        val vw = width.toFloat()
        val vh = height.toFloat()

        var tx = matrixValues[Matrix.MTRANS_X]
        var ty = matrixValues[Matrix.MTRANS_Y]

        tx = if (contentW <= vw) {
            (vw - contentW) / 2f
        } else {
            tx.coerceIn(vw - contentW, 0f)
        }
        ty = if (contentH <= vh) {
            (vh - contentH) / 2f
        } else {
            ty.coerceIn(vh - contentH, 0f)
        }
        matrixValues[Matrix.MTRANS_X] = tx
        matrixValues[Matrix.MTRANS_Y] = ty
        imgMatrix.setValues(matrixValues)
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        scaleDetector.onTouchEvent(event)
        gestureDetector.onTouchEvent(event)
        val zoomed = currentScale > 1.05f
        parent?.requestDisallowInterceptTouchEvent(zoomed || event.pointerCount > 1)

        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                lastTouch.set(event.x, event.y)
                isDragging = true
            }
            MotionEvent.ACTION_MOVE -> {
                if (isDragging && !scaleDetector.isInProgress && zoomed) {
                    val dx = event.x - lastTouch.x
                    val dy = event.y - lastTouch.y
                    imgMatrix.postTranslate(dx, dy)
                    clampMatrix()
                    imageMatrix = imgMatrix
                    lastTouch.set(event.x, event.y)
                }
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                isDragging = false
            }
        }
        return true
    }
}
