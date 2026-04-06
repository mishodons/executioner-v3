import { useEffect, useRef, useState, useCallback } from 'react'
import {
  createChart,
  type IChartApi,
  type ISeriesApi,
  type CandlestickData,
  ColorType,
  CrosshairMode,
  type UTCTimestamp,
  type IPriceLine,
} from 'lightweight-charts'

/**
 * PriceChartPro — Ports the V1 look & feel to a V2-ready React component.
 * Features:
 * - Candlestick Series + Volume Histogram
 * - 2D Grab Panning (Vertical Auto-Scale Override)
 * - Y-Axis Scroll Zoom (Scale Margin adjustment)
 * - Click Price to Autopopulate (via onLevelClick)
 * - OHLC Display on Crosshair Move
 * - Interval Switching (1m, 5m, 15m, 1h, 1d)
 */

interface Setup {
  id: string
  symbol: string
  side: 'long' | 'short'
  liquidity_level: number
  state: string
  // ... (others optional for chart)
}

interface Props {
  symbol: string
  currentPrice: number | null
  setups: Setup[]
  onLevelClick?: (price: number) => void
}

type Interval = '1m' | '5m' | '15m' | '1h' | '1d'

export function PriceChartPro({ symbol, currentPrice, setups, onLevelClick }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null)
  const lastCandleRef = useRef<CandlestickData & { volume: number } | null>(null)
  const onLevelClickRef = useRef(onLevelClick)

  // Update ref when prop changes
  useEffect(() => {
    onLevelClickRef.current = onLevelClick
  }, [onLevelClick])
  
  const [interval, setInterval] = useState<Interval>('15m')
  const [ohlc, setOhlc] = useState<CandlestickData | null>(null)
  const [clickPrice, setClickPrice] = useState<number | null>(null)
  
  // Ref to track custom price lines (dotted lines)
  const priceLinesRef = useRef<IPriceLine[]>([])

  // ---------------------------------------------------------------------------
  // 1. Chart Initialization
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (!containerRef.current) return

    const chart = createChart(containerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: '#131722' },
        textColor: '#d1d4dc',
      },
      grid: {
        vertLines: { color: '#1e222d' },
        horzLines: { color: '#1e222d' },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { 
        borderColor: '#2a2e39',
        scaleMargins: { top: 0.1, bottom: 0.25 }
      },
      timeScale: { 
        borderColor: '#2a2e39', 
        timeVisible: true, 
        rightOffset: 20 
      },
      handleScale: {
        mouseWheel: true,
        pinch: true,
        axisPressedMouseMove: { price: true, time: true },
      },
      width: containerRef.current.clientWidth,
      height: containerRef.current.clientHeight,
    })

    const candleSeries = chart.addCandlestickSeries({
      upColor: '#089981', 
      downColor: '#f23645',
      borderVisible: false, 
      wickUpColor: '#089981', 
      wickDownColor: '#f23645'
    })

    const volumeSeries = chart.addHistogramSeries({
      color: '#26a69a',
      priceFormat: { type: 'volume' },
      priceScaleId: '', // overlay
    })

    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
    })

    chartRef.current = chart
    candleSeriesRef.current = candleSeries
    volumeSeriesRef.current = volumeSeries

    // OHLC Hover Display
    chart.subscribeCrosshairMove((param) => {
      if (!param || !param.time || !param.point) {
        setOhlc(null)
        return
      }
      const data = param.seriesData.get(candleSeries)
      if (data) setOhlc(data as CandlestickData)
    })

    // Click → Autopopulate Level
    chart.subscribeClick((param) => {
      if (!param || !param.point) return
      const price = candleSeries.coordinateToPrice(param.point.y)
      if (price != null && price > 0) {
        setClickPrice(price)
        onLevelClickRef.current?.(price)
      }
    })

    // ── Resizer ──
    const ro = new ResizeObserver(() => {
      if (containerRef.current) {
        chart.applyOptions({ width: containerRef.current.clientWidth })
      }
    })
    ro.observe(containerRef.current)

    return () => {
      ro.disconnect()
      chart.remove()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------------------
  // 2. Custom Interaction Hacks (2D Pan & Axis Zoom)
  // ---------------------------------------------------------------------------

  useEffect(() => {
    const chartContainer = containerRef.current
    if (!chartContainer || !chartRef.current || !candleSeriesRef.current) return

    const chart = chartRef.current
    const series = candleSeriesRef.current

    // (A) Wheel zoom on Price Scale
    const onWheel = (e: WheelEvent) => {
      const rect = chartContainer.getBoundingClientRect()
      const isOverPriceScale = e.clientX >= (rect.right - 65)
      if (isOverPriceScale) {
        e.preventDefault()
        const ps = chart.priceScale('right')
        const margins = (ps.options() as any).scaleMargins || { top: 0.1, bottom: 0.25 }
        const delta = e.deltaY > 0 ? 0.03 : -0.03
        ps.applyOptions({ 
          scaleMargins: { 
            top: Math.max(0, Math.min(0.45, margins.top + delta)), 
            bottom: Math.max(0, Math.min(0.45, margins.bottom + delta)) 
          } 
        })
      }
    }

    // (B) 2D Grab Panning
    let isPanningY = false
    let lastPanY = 0
    let forcedMinPrice: number | null = null
    let forcedMaxPrice: number | null = null

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return
      const rect = chartContainer.getBoundingClientRect()
      const isOverPriceScale = e.clientX >= (rect.right - 65)
      
      if (isOverPriceScale) {
        forcedMinPrice = null
        forcedMaxPrice = null
        series.applyOptions({ autoscaleInfoProvider: () => null })
        return
      }
      
      isPanningY = true
      lastPanY = e.clientY
      
      if (forcedMaxPrice === null || forcedMinPrice === null) {
        const h = chartContainer.clientHeight
        const top = series.coordinateToPrice(0)
        const bot = series.coordinateToPrice(h)
        if (top !== null && bot !== null) {
          forcedMaxPrice = top
          forcedMinPrice = bot
        }
      }
    }

    const onMouseMove = (e: MouseEvent) => {
      if (!isPanningY || forcedMaxPrice === null || forcedMinPrice === null) return
      const dy = e.clientY - lastPanY
      lastPanY = e.clientY
      
      if (Math.abs(dy) > 0) {
        const height = chartContainer.clientHeight
        const pricePerPixel = Math.abs(forcedMaxPrice - forcedMinPrice) / height
        const shift = dy * pricePerPixel
        forcedMaxPrice += shift
        forcedMinPrice += shift
        
        series.applyOptions({
          autoscaleInfoProvider: () => ({
            priceRange: { minValue: forcedMinPrice!, maxValue: forcedMaxPrice! }
          })
        })
      }
    }

    const onMouseUp = () => { isPanningY = false }

    chartContainer.addEventListener('wheel', onWheel, { passive: false })
    chartContainer.addEventListener('mousedown', onMouseDown)
    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)

    return () => {
      chartContainer.removeEventListener('wheel', onWheel)
      chartContainer.removeEventListener('mousedown', onMouseDown)
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [])

  // ---------------------------------------------------------------------------
  // 3. Historical Data Fetching (Hyperliquid API)
  // ---------------------------------------------------------------------------

  const fetchData = useCallback(async (intv: Interval) => {
    if (!candleSeriesRef.current || !volumeSeriesRef.current) return
    
    try {
      const endTime = Date.now()
      const hrsMap: Record<Interval, number> = { "1m": 24, "5m": 72, "15m": 168, "1h": 720, "1d": 2160 }
      const startTime = endTime - (1000 * 60 * 60 * hrsMap[intv])

      const response = await fetch('https://api.hyperliquid.xyz/info', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: "candleSnapshot",
          req: { coin: symbol, interval: intv, startTime: startTime, endTime: endTime }
        })
      })

      const data = await response.json()
      const formatted = data.map((c: any) => ({
        time: (c.t / 1000) as UTCTimestamp,
        open: parseFloat(c.o), high: parseFloat(c.h),
        low: parseFloat(c.l),  close: parseFloat(c.c),
        volume: parseFloat(c.v)
      })).sort((a: any, b: any) => a.time - b.time)

      candleSeriesRef.current.setData(formatted)
      volumeSeriesRef.current.setData(formatted.map((d: any) => ({
        time: d.time,
        value: d.volume,
        color: d.close >= d.open ? 'rgba(8, 153, 129, 0.4)' : 'rgba(242, 54, 69, 0.4)'
      })))

      if (formatted.length > 0) {
        lastCandleRef.current = formatted[formatted.length - 1]
      }
    } catch (e) {
      console.error("Fetch candles error:", e)
    }
  }, [symbol])

  useEffect(() => {
    fetchData(interval)
  }, [fetchData, interval])

  // ---------------------------------------------------------------------------
  // 4. Real-time Ticks (from Feed)
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (!candleSeriesRef.current || !volumeSeriesRef.current || currentPrice === null) return

    const now = Math.floor(Date.now() / 1000)
    const intervalMap: Record<Interval, number> = { "1m": 60, "5m": 300, "15m": 900, "1h": 3600, "1d": 86400 }
    const seconds = intervalMap[interval]
    const minute = (Math.floor(now / seconds) * seconds) as UTCTimestamp

    let last = lastCandleRef.current
    if (!last || (minute as number) > (last.time as number)) {
      last = {
        time: minute, 
        open: currentPrice, 
        high: currentPrice, 
        low: currentPrice, 
        close: currentPrice,
        volume: 0
      }
    } else {
      last.close = currentPrice
      if (currentPrice > last.high) last.high = currentPrice
      if (currentPrice < last.low)  last.low  = currentPrice
    }

    lastCandleRef.current = last
    candleSeriesRef.current.update(last)
    volumeSeriesRef.current.update({
      time: last.time,
      value: last.volume,
      color: last.close >= last.open ? 'rgba(8, 153, 129, 0.4)' : 'rgba(242, 54, 69, 0.4)'
    })
  }, [currentPrice, interval])

  // ---------------------------------------------------------------------------
  // 5. Setup Markers (Price Lines / Arrows)
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (!candleSeriesRef.current) return
    
    /* 
    // 1. Markers (Arrows) - Removed as per user request
    candleSeriesRef.current.setMarkers(
      setups
        .filter(s => s.liquidity_level > 0 && s.symbol === symbol)
        .map(s => ({
          time: (Math.floor(Date.now() / 1000)) as UTCTimestamp,
          position: s.side === 'short' ? 'aboveBar' : 'belowBar',
          color: s.side === 'short' ? '#f23645' : '#089981',
          shape: s.side === 'short' ? 'arrowDown' : 'arrowUp',
          text: `Level ${s.liquidity_level}`,
        }))
    )
    */

    // 2. Dotted Price Lines
    const series = candleSeriesRef.current
    // Clear old lines
    priceLinesRef.current.forEach(line => series.removePriceLine(line))
    priceLinesRef.current = []

    // Add new lines
    const symbolSetups = setups.filter(s => s.liquidity_level > 0 && s.symbol === symbol)
    // console.log(`[PriceChartPro] Drawing ${symbolSetups.length} price lines for ${symbol}`)
    
    symbolSetups.forEach(s => {
      const line = series.createPriceLine({
        price: s.liquidity_level,
        color: s.side === 'short' ? '#f23645' : '#089981',
        lineWidth: 2,
        lineStyle: 1, // Dotted
        axisLabelVisible: true,
        title: `LVL ${s.side.toUpperCase()}`,
      })
      priceLinesRef.current.push(line)
    })
  }, [setups, symbol])

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  const fmtPrice = (p: number) => {
    if (p >= 1000) return p.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
    return p.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 })
  }

  return (
    <div className="relative w-full h-full flex flex-col bg-[#131722] overflow-hidden">
      {/* Top Bar (UI) */}
      <div className="absolute top-3 left-3 z-20 flex items-center gap-3">
        {/* Interval Bar */}
        <div className="flex bg-[#1e222d]/90 p-1 rounded-md border border-[#2a2e39] shadow-lg">
          {(["1m", "5m", "15m", "1h", "1d"] as Interval[]).map(intv => (
            <button
              key={intv}
              onClick={() => setInterval(intv)}
              className={`px-3 py-1 text-[11px] font-bold rounded cursor-pointer transition-all ${
                interval === intv ? 'bg-[#2962ff] text-white' : 'text-[#787b86] hover:text-[#d1d4dc] hover:bg-[#2a2e39]'
              }`}
            >
              {intv}
            </button>
          ))}
        </div>

        {/* OHLC Display */}
        {ohlc && (
          <div className="flex bg-[#1e222d]/90 px-3 py-1.5 rounded-md border border-[#2a2e39] text-[11px] gap-3 font-mono shadow-lg">
            <span className="flex gap-1"><span className="text-[#787b86]">O</span><span style={{ color: ohlc.close >= ohlc.open ? '#089981' : '#f23645' }}>{fmtPrice(ohlc.open)}</span></span>
            <span className="flex gap-1"><span className="text-[#787b86]">H</span><span style={{ color: ohlc.close >= ohlc.open ? '#089981' : '#f23645' }}>{fmtPrice(ohlc.high)}</span></span>
            <span className="flex gap-1"><span className="text-[#787b86]">L</span><span style={{ color: ohlc.close >= ohlc.open ? '#089981' : '#f23645' }}>{fmtPrice(ohlc.low)}</span></span>
            <span className="flex gap-1"><span className="text-[#787b86]">C</span><span style={{ color: ohlc.close >= ohlc.open ? '#089981' : '#f23645' }}>{fmtPrice(ohlc.close)}</span></span>
          </div>
        )}
      </div>

      {/* Chart container */}
      <div ref={containerRef} className="flex-1 w-full h-full" />

      {/* Overlays */}
      <div className="absolute top-1 right-20 z-20 pointer-events-none">
        <span className="text-[48px] font-black text-[#d1d4dc]/5">{symbol}</span>
      </div>

      {/* Click Hint */}
      {clickPrice != null && (
        <div className="absolute bottom-4 left-4 z-20 text-[10px] uppercase font-bold text-yellow-400 bg-[#1e222d]/90 px-2 py-1 rounded border border-[#2a2e39] animate-pulse">
          Armed: {clickPrice.toFixed(4)}
        </div>
      )}
    </div>
  )
}
