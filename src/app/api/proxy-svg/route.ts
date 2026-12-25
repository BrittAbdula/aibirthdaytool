import { NextRequest, NextResponse } from 'next/server'

// Every stored card drawing and blank template lives here (see src/lib/r2.ts).
const CARD_STORAGE_ORIGIN = 'https://store.celeprime.com'
// Plain .svg paths only. /cdn-cgi/ is Cloudflare's own endpoint and can fetch other hosts.
const DRAWING_PATH = /^(?:\/(?!cdn-cgi\/)[\w.-]+)+\.svg$/i

function storedDrawingUrl(value: string): string | null {
  try {
    const { origin, pathname } = new URL(value)
    return origin === CARD_STORAGE_ORIGIN && DRAWING_PATH.test(pathname) ? origin + pathname : null
  } catch {
    return null
  }
}

export async function GET(request: NextRequest) {
  const url = request.nextUrl.searchParams.get('url')
  
  if (!url) {
    return NextResponse.json({ error: 'URL parameter is required' }, { status: 400 })
  }

  const drawingUrl = storedDrawingUrl(url)
  if (!drawingUrl) {
    return NextResponse.json({ error: 'URL is not a stored card drawing' }, { status: 400 })
  }

  try {
    // Storage never redirects, so a redirect is refused. Workers do not support redirect: 'error'.
    const response = await fetch(drawingUrl, { redirect: 'manual' })
    
    if (!response.ok) {
      return NextResponse.json(
        { error: 'Failed to fetch SVG' }, 
        { status: response.status >= 400 ? response.status : 502 }
      )
    }

    const svgContent = await response.text()
    return new NextResponse(svgContent, {
      headers: {
        'Content-Type': 'image/svg+xml',
        'Cache-Control': 'public, max-age=3600',
        // Opened directly, a drawing must not run scripts on our own origin.
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
        'X-Content-Type-Options': 'nosniff'
      }
    })
  } catch (error) {
    console.error('Error fetching SVG:', error)
    return NextResponse.json(
      { error: 'Failed to fetch SVG content' }, 
      { status: 500 }
    )
  }
}
