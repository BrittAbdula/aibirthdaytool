import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { recordMonetizationEvent } from '@/lib/monetization';
import { getCountryCodeFromHeaders } from '@/lib/credits';
import { startAdReward, finishAdReward, rewardedAdUnit } from '@/lib/ad-reward';

export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  // This cookie-authenticated endpoint is only used by our own browser UI.
  if (request.headers.get('origin') !== new URL(request.url).origin) {
    return NextResponse.json({ error: 'Invalid origin' }, { status: 403 });
  }
  const adUnit = rewardedAdUnit();
  if (!adUnit) return NextResponse.json({ message: 'Ads are not available yet. You can buy cards or try again later.' }, { status: 503 });
  try {
    const body = await request.json();
    if (body.action === 'start') {
      const nonce = await startAdReward(session.user.id);
      return nonce ? NextResponse.json({ nonce, adUnit })
        : NextResponse.json({ message: 'Use your available cards first, or try again tomorrow after the ad limit resets.' }, { status: 429 });
    }
    if (body.action !== 'complete' || typeof body.nonce !== 'string' || body.nonce.length > 100) {
      return NextResponse.json({ message: 'A valid ad session is required.' }, { status: 400 });
    }
    const granted = await finishAdReward(session.user.id, body.nonce);
    if (granted === 'granted') {
      await recordMonetizationEvent({
        eventType: 'ad_reward_earned', userId: session.user.id, source: 'ad_reward',
        metadata: { cardsEarned: 1, qualification: 'displayed_3_seconds', country: getCountryCodeFromHeaders(request.headers) ?? 'ZZ' },
      }).catch(error => console.error('Reward analytics failed:', error));
    }
    return granted ? NextResponse.json({ cardsEarned: 1 })
      : NextResponse.json({ message: 'This ad reward has expired or is unavailable. Please try again.' }, { status: 409 });
  } catch (error) {
    console.error('Ad reward failed:', error);
    return NextResponse.json({ message: 'Could not add a card. Please try again.' }, { status: 500 });
  }
}
