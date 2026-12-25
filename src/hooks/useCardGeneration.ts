// hooks/useCardGeneration.ts
import { useState, useCallback, useRef, useEffect } from 'react';
import type { OutputFormat } from '@/lib/style-presets';
import { useSession, signIn } from 'next-auth/react';
import { occasionGroup } from '@/lib/card-intent';
import { trackCard } from '@/lib/card-events';
import { getSampleAttribution } from '@/lib/interactive-sample-events';
import { getCardStatusPollingDelay } from '@/lib/card-status';

interface CardGenerationOptions {
  cardType: string;
  size: string;
  modelId: string;
  formData: Record<string, any>;
  modificationFeedback?: string;
  previousCardId?: string;
  imageCount: number;
  referenceImageUrls?: string[];
  styleId?: string; // selected style preset id
  outputFormat?: OutputFormat; // svg | image | video for backend awareness
}

interface ImageState {
  url: string;
  id: string;
  svgContent: string;
  isLoading: boolean;
  progress: number;
  error: string | null;
  format?: 'svg' | 'html' | 'image' | 'video'; // Add format tracking
  animationTimer?: NodeJS.Timeout; // Store timer ID here
}

export const useCardGeneration = () => {
  const { data: session } = useSession();
  const [imageStates, setImageStates] = useState<ImageState[]>([]);
  const [globalLoading, setGlobalLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAuthDialog, setShowAuthDialog] = useState(false);
  const submittingRef = useRef(false);
  const retryRequests = useRef(new Map<string, string>());
  const pendingAuthRef = useRef<boolean>(false);
  const [savedAuthData, setSavedAuthData] = useState<CardGenerationOptions | null>(null);

  // Function to initialize image states with default values
  const initializeImageStates = useCallback((count: number, defaultUrl: string) => {
    const initialStates: ImageState[] = Array.from({ length: count }).map(() => ({
      url: defaultUrl,
      id: '',
      svgContent: '',
      isLoading: false,
      progress: 0,
      error: null
    }));
    
    setImageStates(current => current.length ? current : initialStates);
  }, []);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      setImageStates(prevStates => {
        prevStates.forEach(state => {
          if (state.animationTimer) {
            clearInterval(state.animationTimer);
          }
        });
        return [];
      });
    };
  }, []);

  const generateCards = useCallback(async (options: CardGenerationOptions) => {
    const { imageCount, cardType, size, modelId, formData, modificationFeedback, previousCardId, referenceImageUrls, styleId, outputFormat } = options;

    if (!session) {
      setSavedAuthData(options);
      pendingAuthRef.current = true;
      setShowAuthDialog(true);
      return { success: false, error: 'auth' }; 
    }

    if (submittingRef.current) return { success: false, error: 'already_processing' };
    submittingRef.current = true;
    setError(null);
    setGlobalLoading(true);
    
    // Get model config to determine format
    const modelConfig = await import('@/lib/model-config').then(m => m.getModelConfig(modelId));
    const generationFormat = outputFormat || modelConfig?.format || 'image';
    
    // Initialize states with animation timer
    const initialImageStates: ImageState[] = Array.from({ length: imageCount }).map((_, index) => {
      const animationIntervalId = setInterval(() => {
        setImageStates(prev => {
          const newStates = [...prev];
          const currentState = newStates[index];

          if (!currentState || !currentState.isLoading || currentState.progress >= 95) { // Stop animation near completion or if not loading
            if (currentState && currentState.animationTimer) clearInterval(currentState.animationTimer);
            return prev;
          }
          
          // Dynamic progress update - slower for video
          const currentProgress = currentState.progress;
          const isVideo = currentState.format === 'video';
          let progressIncrement = isVideo ? 0.3 : 0.5;
          if (currentProgress < 30) progressIncrement = isVideo ? 1.5 : 3;
          else if (currentProgress < 50) progressIncrement = isVideo ? 1 : 2;
          
          newStates[index] = { ...currentState, progress: Math.min(95, currentProgress + progressIncrement) }; // Cap animation progress
          return newStates;
        });
      }, 800);

      return {
        url: '',
        id: '',
        svgContent: '',
        isLoading: true,
        progress: 10, // Start at 10%
        error: null,
        format: generationFormat,
        animationTimer: animationIntervalId, // Store timer ID
      };
    });
    
    setImageStates(initialImageStates);

    try {
      const generatePromises = initialImageStates.map(async (initialState, index) => {
        const payload: Record<string, any> = {
          cardType, size, modelId, ...formData, variationIndex: index,
          ...(generationFormat === 'html' && getSampleAttribution() ? { sampleAttribution: getSampleAttribution() } : {})
        };
        if (referenceImageUrls && referenceImageUrls.length) {
          payload.referenceImageUrls = referenceImageUrls;
        }
        if (styleId) {
          payload.styleId = styleId;
        }
        if (outputFormat) {
          payload.outputFormat = outputFormat;
        }
        if (modificationFeedback) {
          payload.modificationFeedback = modificationFeedback;
          payload.previousCardId = previousCardId; // Ensure previousCardId is passed
        }

        const requestFingerprint = JSON.stringify(payload);
        const requestId = retryRequests.current.get(requestFingerprint) || crypto.randomUUID();
        retryRequests.current.set(requestFingerprint, requestId);
        payload.requestId = requestId;
        try {
          let response: Response | undefined;
          for (let attempt = 0; attempt < 2; attempt++) {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 20000);
            try {
              response = await fetch('/api/generate-card', {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: controller.signal,
              });
              if (response.status < 500) break;
            } catch (error) {
              if (attempt === 1) throw error;
            } finally { clearTimeout(timer); }
          }
          // A lost acknowledgement retries the SAME reservation, even if its
          // first request spent the last available card credit.
          if (!response) throw new Error('Could not connect. Your details are saved. Please try again.');

          if (!response.ok) {
            let errorPayload: { error?: string; message?: string } = {};
            try {
              errorPayload = await response.json();
            } catch {
              errorPayload = {};
            }

            if (response.status === 429) { throw new Error('rate_limit'); }
            if (response.status === 401) { throw new Error('auth'); }
            if (errorPayload.error === 'premium_required') { throw new Error('premium_required'); }
            throw new Error(errorPayload.message || errorPayload.error || 'Failed to start card generation');
          }

          const { cardId } = await response.json();
          const event = { cardId, entry: 'generator', format: generationFormat,
            occasion: occasionGroup(cardType), writingMode: formData.writingMode || 'write' } as const;
          trackCard('generation_submitted', event);
          let isCompleted = false;
          const startPollingTime = Date.now();
          const maxPollingDuration = ['svg', 'html'].includes(generationFormat) ? 610000 : 300000;

          // Update the state with the generated cardId
          setImageStates(prev => {
            const newStates = [...prev];
            if (newStates[index]) {
              newStates[index].id = cardId; // Set cardId
              newStates[index].progress = 20; // Move to initial polling progress
            }
            return newStates;
          });

          while (Date.now() - startPollingTime < maxPollingDuration && !isCompleted) {
            const pollingDelay = getCardStatusPollingDelay(Date.now() - startPollingTime);
            await new Promise(resolve => setTimeout(resolve, pollingDelay));
            if (isCompleted) break; // Check again after delay

            let statusResponse: Response;
            try { statusResponse = await fetch(`/api/card-status?cardId=${cardId}`); }
            catch { continue; } // A disconnect does not cancel the background job.
            if (!statusResponse.ok) {
              console.error(`Failed to check status for ${cardId}, retrying...`);
              setImageStates(prev => {
                const newStates = [...prev];
                if (newStates[index]) {
                  newStates[index].error = 'Temporary connection issue, retrying...';
                }
                return newStates;
              });
              continue; // Continue polling on status check failure
            }

            const statusData = await statusResponse.json();
            if (statusData.status === 'failed') {
              retryRequests.current.delete(requestFingerprint);
              throw new Error(statusData.refunded
                ? 'We couldn’t finish this card. Your card credit has been returned. Your details are saved—please try again.'
                : 'We couldn’t finish this card. Your details are saved—please try again.');
            }
            isCompleted = statusData.status === 'completed';
            
            // Update progress and state based on status
            setImageStates(prev => {
              const newStates = [...prev];
              const currentState = newStates[index];
              if (!currentState) return prev; // Should not happen

              let newProgress = currentState.progress;
              let newIsLoading = true;
              let newError = null;
              let newUrl = currentState.url;
              let newSvgContent = currentState.svgContent;

              switch (statusData.status) {
                case 'pending': newProgress = Math.max(currentState.progress, 30); break;
                case 'processing': newProgress = Math.max(currentState.progress, 50); break;
                case 'completed': 
                  newProgress = 100; 
                  newIsLoading = false; 
                  newUrl = statusData.r2Url || (statusData.responseContent && generationFormat !== 'html' ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(statusData.responseContent)}` : currentState.url);
                  newSvgContent = statusData.responseContent || currentState.svgContent;
                  break;
              }

              // Clear the animation timer if completed or failed
              if (isCompleted && currentState.animationTimer) {
                clearInterval(currentState.animationTimer);
                newStates[index].animationTimer = undefined; // Remove timer reference
              }

              newStates[index] = { 
                ...currentState, 
                progress: newProgress, 
                isLoading: newIsLoading, 
                error: newError,
                url: newUrl, 
                svgContent: newSvgContent,
              };
              
              return newStates;
            });

            // If completed or failed, exit polling loop for this image
            if (isCompleted) break;
          }

          // If loop finished and not completed, it's a timeout
          if (!isCompleted) {
            setImageStates(prev => {
              const newStates = [...prev];
              const currentState = newStates[index];
              if (!currentState) return prev;
              // Clear timer on timeout
              if (currentState.animationTimer) clearInterval(currentState.animationTimer);
              newStates[index] = { ...currentState, isLoading: false, progress: currentState.progress, error: currentState.error || 'Still processing. Check My Cards for your saved result.', animationTimer: undefined };
              return newStates;
            });
            throw new Error('Your card is still processing. Open My Cards to check it; you do not need to generate it again.');
          }

          trackCard('generation_completed', event);
          // The reveal in CardGenerator does the celebrating
          if (isCompleted) {
            retryRequests.current.delete(requestFingerprint);
            return { success: true, index };
          }
          // Should not reach here if logic is correct, but as fallback:
          return { success: false, error: 'Unexpected polling exit', index };

        } catch (innerError: any) {
          // Clean up timer and update state on error during initial fetch or polling loop itself
          setImageStates(prev => {
            const newStates = [...prev];
            const currentState = newStates[index];
            if (currentState && currentState.animationTimer) clearInterval(currentState.animationTimer);
            // Update state with error
            newStates[index] = { ...newStates[index], isLoading: false, progress: newStates[index]?.progress || 0, error: innerError.message, animationTimer: undefined };
            return newStates;
          });
          // Return as failure result for Promise.all
          return { success: false, error: innerError.message, index };
        }
      });

      // Wait for all image generation promises to settle
      const results = await Promise.all(generatePromises);
      
      // Check overall results and update global error/feedback
      const failedResults = results.filter(result => result && !result.success);
      if (failedResults.length > 0) {
        // Handle specific errors like auth or rate limit first
        const authError = failedResults.find(r => r.error === 'auth');
        if(authError) throw new Error('auth'); // Re-throw to trigger auth dialog

        const rateLimitError = failedResults.find(r => r.error === 'rate_limit');
        if(rateLimitError) { throw new Error('rate_limit'); } // Re-throw so the caller can open the paywall

        const premiumRequiredError = failedResults.find(r => r.error === 'premium_required');
        if(premiumRequiredError) { throw new Error('premium_required'); }

        // Collect other errors
        const otherErrors = failedResults
          .filter(r => r.error !== 'auth' && r.error !== 'rate_limit')
          .map(r => r.error);

        if (otherErrors.length > 0) {
          // Only set global error if not already set by individual image timeouts or other issues
          setError(prev => prev || 'Some cards failed to generate: ' + otherErrors.join(', '));
        } else if (failedResults.length > 0) { // Generic failure if no specific error messages
          setError(prev => prev || 'One or more cards failed to generate. Please try again.');
        }
      } else { // All successful
        // Show feedback mode after first successful batch generation
        // Check if at least one card was generated successfully before showing feedback mode
        const anySuccessful = results.some(result => result && result.success);
        // You might want to add logic here to handle feedback mode if it applies per batch
        // For now, leaving the feedback mode logic in CardGenerator component as it was
      }

      return { success: failedResults.length === 0, error: failedResults[0]?.error as string | undefined, results };

    } catch (outerError: any) {
      // Handle top-level errors (auth, rate_limit re-thrown)
      if (outerError.message === 'auth') { /* Handled by re-throwing */ return { success: false, error: 'auth' }; }
      if (outerError.message === 'rate_limit') { /* Handled by re-throwing */ return { success: false, error: 'rate_limit' }; }
      if (outerError.message === 'premium_required') { return { success: false, error: 'premium_required' }; }

      setError(outerError.message || 'An unexpected error occurred.');
      return { success: false, error: outerError.message };

    } finally {
      // Global loading is false when all promises in Promise.all have settled
      submittingRef.current = false;
      setGlobalLoading(false);
      // Individual timers are cleared within each promise now or by useEffect on unmount
    }
  }, [session, setShowAuthDialog]);

  // Effect to handle post-auth generation
  useEffect(() => {
    if (pendingAuthRef.current && session && savedAuthData) {
      pendingAuthRef.current = false;
      setShowAuthDialog(false);
      // Small delay to ensure session is fully loaded and state settled
      const optionsToGenerate = savedAuthData; // Copy data before clearing
      setSavedAuthData(null); // Clear saved data immediately
      setTimeout(() => {
        generateCards(optionsToGenerate);
      }, 500);
    }
  }, [session, savedAuthData, generateCards, setShowAuthDialog]); // Added dependencies

  // Also need to handle cleanup if component unmounts while loading - done in initial useEffect

  return {
    generateCards,
    imageStates,
    globalLoading,
    error,
    showAuthDialog,
    setShowAuthDialog,
    initializeImageStates // Add initialization function
  };
};
