'use client'
import React, { useState, useEffect, useRef } from 'react'
import { useSearchParams } from 'next/navigation'
import { Button } from "@/components/ui/button"
import { WarmButton } from "@/components/ui/warm-button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Alert, AlertDescription } from "@/components/ui/alert"
import Link from 'next/link'
import { ImageViewer } from '@/components/ImageViewer'
import CardShare from './CardShare'
import InteractiveCard from './InteractiveCard'
import { quickType } from '@/lib/quick-card'
import WordingOptions from './WordingOptions'
import { trackCard } from '@/lib/card-events'
import { feelingOptions, feelings, isApology, occasionGroup, personalQuestion, starters } from '@/lib/card-intent'
import { cn } from '@/lib/utils'
import { CardType, CardConfig } from '@/lib/card-config'
import { useSession, signIn } from "next-auth/react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Loader2, Crown, AlertCircle, ArrowRight, ChevronRight, Check, Sparkles, Wand2, ChevronDown, Maximize2 } from 'lucide-react'
import { useCardGeneration } from '@/hooks/useCardGeneration'
import { Paywall } from '@/components/paywall/Paywall'
import { QuotaMeter } from '@/components/paywall/QuotaMeter'
import { useQuota } from '@/hooks/useQuota'
import { getCardCost } from '@/lib/pricing/quota'
import { modelConfigs, type ModelConfig } from '@/lib/model-config'
import { GeneratorSample } from '@/components/InteractiveSample'
import { sampleForOccasion } from '@/lib/interactive-samples'
import type { PaywallIntent } from '@/lib/pricing/paywall'
import { stylePresets, getPresetsForFormat, type OutputFormat } from '@/lib/style-presets'
import LiveCard from '@/components/live-card/LiveCard'
import { ChipChoice, Swatch, chipClass, type Choice } from '@/components/generator/ChipChoice'
import { FormatPicker } from '@/components/generator/FormatPicker'
import { CardMaking, playHint } from '@/components/generator/CardMaking'
import { CardReveal } from '@/components/generator/CardReveal'
import { buildLiveCard, stageColor, type LivePalette } from '@/lib/live-card'
import { readStudioDraft } from '@/lib/studio-draft'
import '@/components/generator/studio.css'
import { getSeoCardTypeLabel } from '@/lib/seo'
import {
  PENDING_CARD_GENERATION_STORAGE_KEY,
  buildPendingCardGeneration,
  parsePendingCardGeneration,
} from '@/lib/pending-card-generation'

/** The two colours that say most about a palette. */
const swatchOf = (palette: LivePalette): [string, string] => [palette.bg, palette.base === palette.bg ? palette.accents[0] : palette.base]

const STEPS = [
  { tab: 'Who', title: 'Who is it for?', description: 'Start with their name and watch the card come to life.' },
  { tab: 'Words', title: 'What do you want to say?', description: 'One true detail beats ten nice adjectives. Skip anything you’d rather keep to yourself.' },
  { tab: 'Format', title: 'How should it open?', description: 'Your card stays off the gallery unless you publish it in the editor.' },
]

const pickDefaultModelForFormat = (fmt: OutputFormat): ModelConfig => {
  if (fmt === 'html') return modelConfigs.find(m => m.id === 'Free_HTML') || modelConfigs[0]
  if (fmt === 'video') return modelConfigs.find(m => m.format === 'video' && m.tier === 'Premium' && m.id.includes('Fast')) || modelConfigs[0]
  if (fmt === 'image') return modelConfigs.find(m => m.format === 'image' && m.tier === 'Free') || modelConfigs[0]
  return modelConfigs.find(m => m.format === 'svg' && m.tier === 'Free') || modelConfigs[0]
}

const getTierOptionsForFormat = (fmt: OutputFormat) => {
  if (fmt === 'html') return { base: pickDefaultModelForFormat('html'), pro: undefined }
  if (fmt === 'svg') return { base: modelConfigs.find(m => m.id === 'Free_SVG') || pickDefaultModelForFormat('svg'), pro: undefined }
  if (fmt === 'image') return { base: modelConfigs.find(m => m.id === 'Free_Image') || pickDefaultModelForFormat('image'), pro: modelConfigs.find(m => m.id === 'Premium_Image') }
  return { base: modelConfigs.find(m => m.id === 'Premium_Video_Fast') || pickDefaultModelForFormat('video'), pro: undefined }
}

const RECIPIENT_TRAIT_CHIPS = ['Funny', 'Gentle', 'Ambitious', 'Creative', 'Calm', 'Brave', 'Warm', 'Adventurous']
const RELATIONSHIP_VIBE_CHIPS = ['Playful', 'Heartfelt', 'Romantic', 'Respectful', 'Cozy', 'Nostalgic']

const normalizeChipValues = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.map(item => String(item).trim()).filter(Boolean)
  if (typeof value === 'string') {
    return value.split(',').map(item => item.trim()).filter(Boolean)
  }
  return []
}

const CustomSelect = ({ value, onValueChange, placeholder, options, customValue, onCustomValueChange, required, label }: any) => {
  const [isCustom, setIsCustom] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (isCustom && inputRef.current) inputRef.current.focus(); }, [isCustom]);
  return (
    <div className="relative">
      {!isCustom ? (
        <Select value={value} onValueChange={(val) => { if (val === "custom") setIsCustom(true); else onValueChange(val); }} required={required && !isCustom}>
          <SelectTrigger className="h-12 w-full bg-white"><SelectValue placeholder={placeholder} /></SelectTrigger>
          <SelectContent>
            <SelectItem value="custom" className="text-primary font-medium">✨ Custom {label}</SelectItem>
            {options.map((option: string) => (<SelectItem key={option} value={option}>{option}</SelectItem>))}
          </SelectContent>
        </Select>
      ) : (
        <div className="relative animate-in fade-in zoom-in duration-200">
          <Input ref={inputRef} value={customValue} onChange={(e) => { onCustomValueChange(e.target.value); onValueChange(e.target.value); }} placeholder={`Enter custom ${label.toLowerCase()}`} className="pr-10 border-primary focus-visible:ring-primary h-12 bg-white" required={required} />
          <Button type="button" variant="ghost" size="sm" className="absolute right-1.5 top-1/2 -translate-y-1/2 h-8 w-8 p-0 hover:bg-red-50 text-red-400 hover:text-red-500 rounded-full" onClick={() => { setIsCustom(false); onCustomValueChange(""); onValueChange(""); }}>×</Button>
        </div>
      )}
    </div>
  );
};

export default function CardGenerator({
  wishCardType,
  cardConfig,
  headingLevel = 'h1',
}: {
  wishCardType: CardType,
  cardConfig: CardConfig
  headingLevel?: 'h1' | 'h2'
}) {
  const { data: session, status } = useSession()
  const searchParams = useSearchParams()
  const searchParamString = searchParams.toString()
  const [currentCardType, setCurrentCardType] = useState<CardType>(wishCardType)
  const [formData, setFormData] = useState<Record<string, any>>({})
  const [finishedType, setFinishedType] = useState('')
  const started = useRef(false)
  const result = useRef<HTMLDivElement>(null)
  const [customValues, setCustomValues] = useState<Record<string, string>>({})
  const [selectedSize, setSelectedSize] = useState('portrait')
  const defaultSelectedModel = modelConfigs.find(m => m.id === 'Free_SVG') || modelConfigs[0]
  const [selectedModel, setSelectedModel] = useState<ModelConfig>(defaultSelectedModel)
  const [selectedFormat, setSelectedFormat] = useState<OutputFormat>(defaultSelectedModel.format)
  const appliedSampleFormat = useRef(false)
  useEffect(() => {
    if (appliedSampleFormat.current) return
    appliedSampleFormat.current = true
    if (new URLSearchParams(searchParamString).get('format') === 'interactive') setSelectedFormat('html')
  }, [searchParamString])
  const [selectedStyleId, setSelectedStyleId] = useState<string | null>(null)
  const [selectedTier, setSelectedTier] = useState<'base' | 'pro'>('base')
  const [styleDialogOpen, setStyleDialogOpen] = useState(false)
  const [uploadedRefUrls, setUploadedRefUrls] = useState<string[]>([])
  const [isRefUploading, setIsRefUploading] = useState(false)
  const refPhotoInputRef = useRef<HTMLInputElement>(null)
  const [isAuthLoading, setIsAuthLoading] = useState(false)
  const [isPaywallOpen, setIsPaywallOpen] = useState(false)
  const [paywallIntent, setPaywallIntent] = useState<PaywallIntent>('default')
  const { quota, refresh: refreshQuota } = useQuota()
  // Pack credits buy the same capabilities a subscription does, so the gates ask
  // about paid access rather than about a subscription.
  const isPremiumUser = !!quota?.hasPaidAccess
  const [errorToast, setErrorToast] = useState<{title: string; message: string; type: 'error' | 'warning' | 'info'} | null>(null);
  const hasResumedPendingGenerationRef = useRef(false)
  const [showAdvancedOptions, setShowAdvancedOptions] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [showMobileActionBar, setShowMobileActionBar] = useState(true)
  const generatorRootRef = useRef<HTMLDivElement>(null)
  
  // Wizard State
  const [currentStep, setCurrentStep] = useState(1);
  const TOTAL_STEPS = STEPS.length;

  const {
    generateCards,
    imageStates,
    globalLoading,
    error: generationError,
    showAuthDialog,
    setShowAuthDialog,
  } = useCardGeneration()

  const error = generationError || null;
  const isLoading = globalLoading;

  const cardTypeOptions = React.useMemo(() => {
    const defaults = ['birthday','love','sorry','thank-you','anniversary','congratulations','get-well','graduation','valentine','wedding','holiday','baby'];
    const key = (type: string) => type.replace(/-/g, '')
    const types = [wishCardType, ...defaults.filter(type => key(type) !== key(wishCardType))]
    return types.map((type): Choice => ({
      value: type,
      label: getSeoCardTypeLabel(type).replace(/-/g, ' '),
      swatch: swatchOf(buildLiveCard({ cardType: type }).palette),
    }));
  }, [wishCardType]);

  const normalizedRelationship = React.useMemo(() => {
    const params = new URLSearchParams(searchParamString);
    const rawValue = params.get('relationship') || params.get('to') || '';
    return rawValue
      .split(/[-_\s]+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
      .join(' ');
  }, [searchParamString]);

  const prefilledValues = React.useMemo(() => {
    const params = new URLSearchParams(searchParamString);
    const signedValue = params.get('signed') || params.get('senderName') || '';
    const recipientValue = params.get('recipientName') || '';
    const messageValue = params.get('message') || '';
    const toneValue = params.get('tone') || '';
    const languageValue = params.get('language') || '';

    return {
      ...(normalizedRelationship && { relationship: normalizedRelationship, to: normalizedRelationship }),
      ...(recipientValue && { recipientName: recipientValue }),
      ...(signedValue && { signed: signedValue, senderName: signedValue }),
      ...(messageValue && { message: messageValue }),
      ...(toneValue && { tone: toneValue }),
      ...(languageValue && { language: languageValue }),
    };
  }, [normalizedRelationship, searchParamString]);

  // Existing logic for auth, effects, etc.
  useEffect(() => {
    setCurrentCardType(wishCardType)
    const initialFormData: Record<string, any> = {};
    cardConfig.fields.forEach(field => {
      if (field.type === 'select' && !field.optional && field.defaultValue) {
        // Several generators default to "Myself"; nearly every card is for someone else.
        initialFormData[field.name] = field.defaultValue === 'Myself' && field.options?.includes('Friend') ? 'Friend' : field.defaultValue;
      }
    });
    setFormData({ ...initialFormData, ...readStudioDraft(), ...prefilledValues });
  }, [wishCardType, cardConfig, prefilledValues]);

  useEffect(() => {
    if (!selectedFormat) return;
    const tiers = getTierOptionsForFormat(selectedFormat);
    if (selectedTier === 'pro' && !tiers.pro) {
      setSelectedTier('base');
      setSelectedModel(tiers.base);
      return;
    }
    const nextModel = selectedTier === 'pro' && tiers.pro ? tiers.pro : tiers.base;
    setSelectedModel(nextModel);
    if (selectedFormat === 'svg' || selectedFormat === 'html') setSelectedStyleId(null);
    else if (selectedStyleId) {
      const style = stylePresets.find(s => s.id === selectedStyleId);
      if (style && !style.formats.includes(selectedFormat)) setSelectedStyleId(null);
    }
  }, [selectedFormat, selectedStyleId, selectedTier]);

  useEffect(() => {
    const node = generatorRootRef.current
    if (!node || typeof IntersectionObserver === 'undefined') return

    const observer = new IntersectionObserver(
      ([entry]) => setShowMobileActionBar(entry.isIntersecting),
      { threshold: 0.08 }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [isLoading, finishedType])

  const handleInputChange = (name: string, value: any) => {
    setFormData(prev => ({ ...prev, [name]: value }))
  }

  const toggleRecipientTrait = (trait: string) => {
    setFormData(prev => {
      const current = normalizeChipValues(prev.recipientTraits);
      const exists = current.includes(trait);
      const next = exists
        ? current.filter(item => item !== trait)
        : [...current, trait].slice(0, 3);
      return { ...prev, recipientTraits: next };
    });
  }

  const toggleRelationshipVibe = (vibe: string) => {
    setFormData(prev => ({
      ...prev,
      relationshipVibe: prev.relationshipVibe === vibe ? '' : vibe
    }));
  }

  const handleReferenceUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setIsRefUploading(true)
    try {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        throw new Error('Please upload a JPG, PNG, or WebP image.')
      }
      if (file.size === 0 || file.size > 30 * 1024 * 1024) {
        throw new Error('Please upload a non-empty image up to 30 MB.')
      }
      const fd = new FormData()
      fd.append('file', file)
      fd.append('uploadPath', 'images/user-uploads')
      fd.append('fileName', file.name)

      const res = await fetch('/api/reference/upload', { method: 'POST', body: fd })
      const data = await res.json()
      if (!res.ok || !data?.data?.downloadUrl) {
        throw new Error(data?.msg || 'We could not upload that reference image. Try again.')
      }
      setUploadedRefUrls([data.data.downloadUrl])
    } catch (uploadError) {
      console.error(uploadError)
      setErrorToast({
        title: 'Upload failed',
        message: uploadError instanceof Error ? uploadError.message : 'We could not upload that reference image. Try a different file.',
        type: 'warning'
      })
    } finally {
      setIsRefUploading(false)
      e.target.value = ''
    }
  }

  const getMissingFieldsForStep = () => {
    if (currentStep !== 1) return [];

    return ['to', 'relationship', 'recipientName']
      .map((fieldName) => cardConfig.fields.find((field) => field.name === fieldName))
      .filter((field): field is NonNullable<typeof cardConfig.fields[number]> => Boolean(field && !field.optional))
      .filter((field) => {
        const value = formData[field.name];
        return typeof value !== 'string' || value.trim().length === 0;
      });
  };

  const pendingOptions = useRef<Parameters<typeof generateCards>[0] | null>(null);
  const generationInFlight = useRef(false);
  const runGeneration = React.useCallback(async (options: Parameters<typeof generateCards>[0]) => {
    if (generationInFlight.current) return;
    generationInFlight.current = true;
    setErrorToast(null);
    try {
      const balance = await refreshQuota();
      if (!balance) {
        setErrorToast({ title: 'Could not check your cards', message: 'Please try again.', type: 'error' });
        return;
      }
      const cost = getCardCost(options.outputFormat || 'svg');
      if (!balance.unlimited && Math.max(balance.packRemaining, balance.trialRemaining || 0, balance.adRemaining || 0) < cost) {
        pendingOptions.current = options;
        setPaywallIntent('daily_limit');
        setIsPaywallOpen(true);
        return;
      }
      setFinishedType('')
      const result = await generateCards(options);
      if (result.success) {
        pendingOptions.current = null;
        setFinishedType(options.cardType);
      } else if (result.error === 'rate_limit') {
        pendingOptions.current = options;
        setPaywallIntent('daily_limit');
        setIsPaywallOpen(true);
      } else if (result.error === 'premium_required') {
        setPaywallIntent(selectedFormat === 'video' ? 'video' : 'premium_style');
        setIsPaywallOpen(true);
      } else setErrorToast({ title: 'Your card isn’t ready', message: result.error || 'Your details are saved. Please try again.', type: 'error' });
      await refreshQuota();
    } catch {
      setErrorToast({ title: 'System Error', message: 'Something went wrong', type: 'error' });
    } finally {
      generationInFlight.current = false;
    }
  }, [generateCards, refreshQuota, selectedFormat]);

  const handleGenerateCard = React.useCallback(async () => {
    if (!session) {
      const pendingGeneration = buildPendingCardGeneration({
        generatorCardType: wishCardType,
        cardType: currentCardType,
        formData: { ...formData },
        customValues: { ...customValues },
        selectedSize,
        selectedModelId: selectedModel.id,
        selectedFormat,
        selectedStyleId,
        selectedTier,
        uploadedRefUrls: [...uploadedRefUrls],
        isPrivateCard: true,
        currentStep,
      });
      try {
        window.localStorage.setItem(
          PENDING_CARD_GENERATION_STORAGE_KEY,
          JSON.stringify(pendingGeneration)
        );
      } catch {
        setErrorToast({
          title: 'Could not save your draft',
          message: 'Please enable browser storage before signing in.',
          type: 'error'
        });
        return;
      }
      setShowAuthDialog(true);
      return;
    }

    if (selectedFormat === 'video' && !isPremiumUser) {
      setPaywallIntent('video')
      setIsPaywallOpen(true);
      return;
    }

    const options = {
      cardType: currentCardType,
      size: selectedSize,
      modelId: selectedModel.id,
      formData: { ...formData, isPublic: false },
      imageCount: 1, // Force 1 for simplicity in wizard
      referenceImageUrls: selectedFormat === 'image' ? uploadedRefUrls : [],
      styleId: selectedFormat === 'image' ? (selectedStyleId || undefined) : undefined,
      outputFormat: selectedFormat
    };

    await runGeneration(options);
  }, [
    currentStep,
    currentCardType,
    customValues,
    formData,
    isPremiumUser,
    runGeneration,
    selectedFormat,
    selectedModel,
    selectedSize,
    selectedStyleId,
    selectedTier,
    session,
    setShowAuthDialog,
    uploadedRefUrls,
    wishCardType,
  ]);

  useEffect(() => {
    // The resume path asks the server for fresh entitlements, so it has to be
    // async; useEffect callbacks cannot be.
    const resumePendingGeneration = async () => {
      if (status !== 'authenticated' || !session || hasResumedPendingGenerationRef.current) return

      const rawPendingGeneration = window.localStorage.getItem(PENDING_CARD_GENERATION_STORAGE_KEY)
      const pendingGeneration = parsePendingCardGeneration(rawPendingGeneration)
      if (!pendingGeneration) {
        if (rawPendingGeneration) {
          window.localStorage.removeItem(PENDING_CARD_GENERATION_STORAGE_KEY)
        }
        return
      }
      if (pendingGeneration.generatorCardType !== wishCardType) return

      const pendingModel = modelConfigs.find(model => model.id === pendingGeneration.selectedModelId)
      if (!pendingModel) {
        window.localStorage.removeItem(PENDING_CARD_GENERATION_STORAGE_KEY)
        return
      }

      hasResumedPendingGenerationRef.current = true
      window.localStorage.removeItem(PENDING_CARD_GENERATION_STORAGE_KEY)
      setCurrentCardType(pendingGeneration.cardType as CardType)
      setFormData(pendingGeneration.formData)
      setCustomValues(pendingGeneration.customValues)
      setSelectedSize(pendingGeneration.selectedSize)
      setSelectedModel(pendingModel)
      setSelectedFormat(pendingGeneration.selectedFormat)
      setSelectedStyleId(pendingGeneration.selectedStyleId)
      setSelectedTier(pendingGeneration.selectedTier)
      setUploadedRefUrls(pendingGeneration.uploadedRefUrls)
      setCurrentStep(pendingGeneration.currentStep)
      setShowAuthDialog(false)

      const refreshed = await refreshQuota()
      if (pendingGeneration.selectedFormat === 'video' && !refreshed?.hasPaidAccess) {
        setPaywallIntent('video')
        setIsPaywallOpen(true)
        return
      }

      void runGeneration({
        cardType: pendingGeneration.cardType,
        size: pendingGeneration.selectedSize,
        modelId: pendingGeneration.selectedModelId,
        formData: {
          ...pendingGeneration.formData,
          isPublic: false,
        },
        imageCount: 1,
        referenceImageUrls: pendingGeneration.selectedFormat === 'image'
          ? pendingGeneration.uploadedRefUrls
          : [],
        styleId: pendingGeneration.selectedFormat === 'image'
          ? (pendingGeneration.selectedStyleId || undefined)
          : undefined,
        outputFormat: pendingGeneration.selectedFormat,
      })
    }

    void resumePendingGeneration()
  }, [refreshQuota, runGeneration, session, setShowAuthDialog, status, wishCardType])

  const handleLogin = async () => {
    try {
      setIsAuthLoading(true);
      await signIn('google', { callbackUrl: window.location.href });
    } catch (error) { setIsAuthLoading(false); }
  }

  const renderField = (field: CardConfig['fields'][0]) => {
    const isRequired = !field.optional;
    const labelClass = `${isRequired ? 'after:content-["*"] after:ml-0.5 after:text-primary font-medium text-gray-700' : 'font-medium text-gray-700'}`;
    
    // Filter out fields not relevant to current format
    if (Array.isArray((field as any).formats) && !(field as any).formats.includes(selectedFormat)) return null;

    const inputComponent = (() => {
      switch (field.type) {
        case 'text':
        case 'number':
          return (
            <Input
              id={field.name}
              type={field.type}
              value={formData[field.name] || ''}
              onChange={(e) => handleInputChange(field.name, e.target.value)}
              placeholder={field.placeholder}
              className="h-12 bg-white text-base"
              required={isRequired}
            />
          );
        case 'textarea':
          return (
            <Textarea
              id={field.name}
              value={formData[field.name] || ''}
              onChange={(e) => handleInputChange(field.name, e.target.value)}
              placeholder={field.placeholder}
              rows={3}
              className="min-h-[100px] resize-none bg-white text-base"
              required={isRequired}
            />
          );
        case 'select':
          return (
            <CustomSelect
              value={formData[field.name] || ''}
              onValueChange={(value: string) => handleInputChange(field.name, value)}
              customValue={customValues[field.name] || ''}
              onCustomValueChange={(value: string) => setCustomValues(prev => ({ ...prev, [field.name]: value }))}
              placeholder={field.placeholder?.replace('(optional)', '')}
              options={field.options || []}
              required={isRequired}
              label={field.label}
            />
          );
        case 'age':
          return (
            <Input
              id={field.name}
              inputMode="numeric"
              maxLength={3}
              value={formData[field.name] || ''}
              onChange={(e) => handleInputChange(field.name, e.target.value.replace(/\D/g, ''))}
              placeholder={field.name === 'yearsTogether' ? '12' : '30'}
              className="h-12 w-28 bg-white text-base"
            />
          );
        default: return null;
      }
    })();

    return (
      <div key={field.name} className="space-y-2 animate-in slide-in-from-bottom-2 duration-300">
        {field.label && <Label htmlFor={field.name} className={labelClass}>{field.label}</Label>}
        {inputComponent}
      </div>
    );
  }

  const writingMode = formData.writingMode || 'write'
  const exact = writingMode === 'exact'
  const eventFields = { occasion: occasionGroup(currentCardType), entry: 'generator' } as const
  const nextStep = () => {
    const missingFields = getMissingFieldsForStep();
    if (missingFields.length > 0) {
      setErrorToast({
        title: 'Missing details',
        message: `Add ${missingFields.map((field) => field.name === 'recipientName' ? 'their name' : 'who they are to you').join(' and ')} before continuing.`,
        type: 'warning'
      });
      return;
    }

    if (currentStep === 1 && !currentCardType.trim()) {
      setErrorToast({ title: 'What’s the occasion', message: 'Pick one or type your own before continuing.', type: 'warning' })
      return
    }
    if (currentStep === 1) trackCard('occasion_selected', eventFields)
    if (currentStep === 2) {
      if ((exact || writingMode === 'polish') && !formData.message?.trim()) {
        setErrorToast({ title: 'Add your words', message: 'Paste your message or choose Write it for me.', type: 'warning' })
        return
      }
      if ((formData.message?.length || 0) > 3000) {
        setErrorToast({ title: 'Long letter', message: 'Please shorten your message to 3,000 characters.', type: 'warning' })
        return
      }
      if (formData.sharedMemory?.trim() || formData.insideJokeOrMotif?.trim()) trackCard('personal_detail_added', eventFields)
    }
    setErrorToast(null);
    setCurrentStep(prev => Math.min(prev + 1, TOTAL_STEPS));
    generatorRootRef.current?.scrollIntoView({ block: 'start' })
  };
  const prevStep = () => {
    setErrorToast(null)
    setCurrentStep(prev => Math.max(prev - 1, 1))
    generatorRootRef.current?.scrollIntoView({ block: 'start' })
  }

  const seoCardLabel = getSeoCardTypeLabel(currentCardType)
  const interactiveSample = sampleForOccasion(currentCardType)
  const chooseInteractiveSample = () => {
    setSelectedFormat('html')
    setSelectedTier('base')
    generatorRootRef.current?.scrollIntoView({ behavior: 'auto', block: 'start' })
  }
  const qualityOptions = getTierOptionsForFormat(selectedFormat)
  const generatorTitle = currentCardType === 'birthday'
    ? 'Birthday Card Maker'
    : `${seoCardLabel} Card Maker`
  const HeadingTag = headingLevel === 'h2' ? 'h2' : 'h1'
  const recipientName = (formData.recipientName || '').toString().trim()
  const finalActionLabel = isLoading
    ? 'Generating card...'
    : selectedFormat === 'image' && isRefUploading ? 'Uploading photo...' : recipientName && recipientName.length <= 9 ? `Make ${recipientName}’s card` : 'Make the card'
  const completedCard = finishedType && imageStates[0]?.id && imageStates[0].url ? imageStates[0] : null
  useEffect(() => {
    if (isLoading) result.current?.scrollIntoView({ block: 'start' })
    if (!completedCard) return
    result.current?.scrollIntoView({ block: 'start' })
    trackCard('result_viewed', { entry: 'generator', cardId: completedCard.id, format: completedCard.format })
  }, [completedCard, isLoading])
  const currentStepMeta = STEPS[currentStep - 1]
  const liveCard = {
    cardType: currentCardType, recipientName: formData.recipientName, signed: formData.signed, message: formData.message,
    sharedMemory: formData.sharedMemory, goal: formData.goal, age: formData.age, yearsTogether: formData.yearsTogether,
  }
  const sketch = buildLiveCard(liveCard)

  const renderRecipientFields = () => {
    const allFields = [...cardConfig.fields, ...(cardConfig.advancedFields || [])]
    const find = (name: string) => allFields.find(field => field.name === name)
    const nameField = find('recipientName')
    const relationshipFields = ['to', 'relationship'].map(find).filter((field): field is NonNullable<typeof field> => !!field)
    const countField = currentCardType === 'anniversary' ? find('yearsTogether') : currentCardType === 'birthday' ? find('age') : undefined
    return (
      <div className="space-y-7">
        {(nameField || countField) && <div className="flex flex-wrap items-end gap-4">
          {nameField && <div className="min-w-[200px] flex-1">
            <Label htmlFor="recipientName" className="text-sm font-semibold text-[#202A3D]">Their name</Label>
            <Input id="recipientName" value={formData.recipientName || ''} autoComplete="off" maxLength={200} required={!nameField.optional}
              onChange={event => handleInputChange('recipientName', event.target.value)}
              placeholder={currentCardType === 'anniversary' ? 'Ana & Leo' : 'Maya, Mum, bestie…'}
              className="mt-2.5 h-14 rounded-xl bg-white font-serif text-xl text-[#202A3D] placeholder:font-normal placeholder:text-[#8A7F88]" />
          </div>}
          {countField && <div>
            <Label htmlFor={countField.name} className="text-sm font-semibold text-[#202A3D]">{countField.name === 'age' ? 'Turning' : 'Years together'} <span className="font-normal text-[#6B7280]">(optional)</span></Label>
            <Input id={countField.name} inputMode="numeric" maxLength={3} value={formData[countField.name] || ''}
              onChange={event => handleInputChange(countField.name, event.target.value.replace(/\D/g, ''))}
              placeholder={countField.name === 'age' ? '30' : '12'} className="mt-2.5 h-14 w-28 rounded-xl bg-white font-serif text-xl" />
          </div>}
        </div>}
        {relationshipFields.map(field => field.options?.length
          ? <ChipChoice key={field.name} label="They’re my…" value={formData[field.name] || ''} customPlaceholder="e.g. neighbour, coach, godmother"
              options={[...field.options.filter(option => !['Myself', 'Other'].includes(option)), ...field.options.filter(option => option === 'Myself')].map(option => ({ value: option, label: option }))}
              onChange={value => handleInputChange(field.name, value)} />
          : renderField(field))}
        <ChipChoice label="The occasion" value={currentCardType} visible={6} options={cardTypeOptions} customPlaceholder="e.g. retirement, new home"
          onChange={value => {
            setCurrentCardType(value as CardType)
            handleInputChange('goal', '')
          }} />
        <Link href={`/quick/?occasion=${quickType(currentCardType)}`} className="inline-block text-sm font-medium text-primary underline underline-offset-4">
          In a hurry? Make a free card without signing in
        </Link>
      </div>
    )
  }

  const renderPersonalTouchFields = () => {
    const selectedTraits = normalizeChipValues(formData.recipientTraits);
    const selectedVibe = (formData.relationshipVibe || '').toString();

    return (
      <div className="space-y-5 rounded-lg border border-[#F1D6DF] bg-[#FFF8F6] p-4">
        <div>
          <h4 className="text-base font-semibold text-[#202A3D]">Personal touch</h4>
          <p className="mt-1 text-sm leading-6 text-[#6B7280]">
            A single memory, trait, or motif is enough.
          </p>
        </div>

        <div className="space-y-2">
          <Label className="font-medium text-[#202A3D]">Recipient traits</Label>
          <div className="flex flex-wrap gap-2">
            {RECIPIENT_TRAIT_CHIPS.map((trait) => {
              const selected = selectedTraits.includes(trait);
              return (
                <button
                  key={trait}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleRecipientTrait(trait)}
                  className={cn(
                    "min-h-[44px] rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
                    selected ? "border-primary bg-primary text-white" : "border-[#F1D6DF] bg-white text-[#202A3D] hover:bg-primary/10"
                  )}
                >
                  {trait}
                </button>
              )
            })}
          </div>
          <p className="text-xs text-[#6B7280]">Pick up to 3.</p>
        </div>

        <div className="space-y-2">
          <Label className="font-medium text-[#202A3D]">Relationship vibe</Label>
          <div className="flex flex-wrap gap-2">
            {RELATIONSHIP_VIBE_CHIPS.map((vibe) => {
              const selected = selectedVibe === vibe;
              return (
                <button
                  key={vibe}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleRelationshipVibe(vibe)}
                  className={cn(
                    "min-h-[44px] rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
                    selected ? "border-[#202A3D] bg-[#202A3D] text-white" : "border-[#F1D6DF] bg-white text-[#202A3D] hover:bg-[#FFF1EE]"
                  )}
                >
                  {vibe}
                </button>
              )
            })}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="insideJokeOrMotif" className="font-medium text-[#202A3D]">Inside joke or motif</Label>
            <Input
              id="insideJokeOrMotif"
              value={formData.insideJokeOrMotif || ''}
              onChange={(e) => handleInputChange('insideJokeOrMotif', e.target.value)}
              placeholder="e.g. blue umbrella"
              className="h-12 border-[#F1D6DF] bg-white"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="avoidDetails" className="font-medium text-[#202A3D]">Avoid</Label>
            <Input
              id="avoidDetails"
              value={formData.avoidDetails || ''}
              onChange={(e) => handleInputChange('avoidDetails', e.target.value)}
              placeholder="e.g. no cheesy hearts"
              className="h-12 border-[#F1D6DF] bg-white"
            />
          </div>
        </div>
      </div>
    )
  }

  const renderMessageFields = () => (
    <div className="space-y-7 text-[#202A3D]">
      <fieldset>
        <legend className="text-sm font-semibold">How do you want them to feel?</legend>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {feelingOptions(currentCardType).map(goal => (
            <button key={goal} type="button"
              aria-pressed={formData.goal === goal} className={chipClass(formData.goal === goal)}
              onClick={() => {
                handleInputChange('goal', formData.goal === goal ? '' : goal)
                if (formData.goal !== goal) trackCard('emotion_selected', { ...eventFields, goal })
              }}>
              <Swatch colors={swatchOf(buildLiveCard({ cardType: currentCardType, goal }).palette)} />{feelings[goal][0]}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="space-y-2">
        <Label htmlFor="sharedMemory">{personalQuestion(currentCardType, formData.to || formData.relationship || '', formData.goal)}</Label>
        <Textarea id="sharedMemory" value={formData.sharedMemory || ''} maxLength={800} rows={2}
          onChange={event => handleInputChange('sharedMemory', event.target.value)}
          placeholder={isApology(currentCardType) ? (formData.goal === 'repair' ? 'I’ll put my phone away when we talk.' : 'I kept interrupting when they needed me to listen.') :
            formData.goal === 'miss' ? 'Our long walks home after school.' : 'They always steal half my fries.'}
          className="min-h-20 resize-y bg-white text-base" />
      </div>
      <div className="space-y-3">
        <Label htmlFor="message">Your message</Label>
        <div role="group" aria-label="Who writes the message" className="grid grid-cols-3 gap-1 rounded-xl bg-[#F8ECEE] p-1">
          {([['write', 'Write it for me'], ['polish', 'Improve mine'], ['exact', 'Keep my words']] as const).map(([mode, label]) => (
            <button key={mode} type="button" aria-pressed={writingMode === mode}
              className={cn('min-h-11 rounded-lg px-2 text-sm font-semibold leading-tight transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                writingMode === mode ? 'bg-white text-[#202A3D] shadow-sm' : 'text-[#6B5560] hover:text-[#202A3D]')}
              onClick={() => {
                handleInputChange('writingMode', mode)
                if (mode !== 'write') setSelectedFormat('html')
              }}>{label}</button>
          ))}
        </div>
        <Textarea id="message" aria-label="Card message" value={formData.message || ''} rows={3} maxLength={3000}
          className="resize-y bg-white text-base" onChange={event => handleInputChange('message', event.target.value)}
          placeholder={writingMode === 'write' ? 'Leave blank for AI, or write your own message' : 'Paste your own words here'} />
        {exact ? <p className="text-sm text-slate-600">Your message stays as written. Interactive adds a separate surprise you can edit.</p> : session ?
          <WordingOptions key={currentCardType + writingMode + formData.goal} context={{
            part: 'message', cardType: currentCardType, relationship: formData.to || formData.relationship,
            detail: formData.sharedMemory, goal: formData.goal, message: formData.message, language: formData.language,
          }} onChoose={text => {
            handleInputChange('message', text)
            handleInputChange('writingMode', 'write')
          }} /> :
          <details>
            <summary className="cursor-pointer text-sm font-medium text-primary">Try a starting line</summary>
            {starters(currentCardType).map(text => <button key={text} type="button"
              className="block w-full border-b py-3 text-left text-sm hover:text-primary"
              onClick={() => handleInputChange('message', text)}>{text}</button>)}
          </details>}
        {writingMode === 'polish' && <p className="text-sm text-slate-600">AI will polish your draft while keeping your meaning. Review it before sharing.</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor="signed">Signed (optional)</Label>
        <Input id="signed" className="h-12 bg-white text-base" placeholder="Your name or nickname" maxLength={300} value={formData.signed || ''}
          onChange={event => handleInputChange('signed', event.target.value)} />
      </div>
      <details>
        <summary className="cursor-pointer py-2 font-medium text-primary">Add more details</summary>
        <div className="mt-3 space-y-4">
          {cardConfig.fields.filter(field => ['language', 'tone'].includes(field.name)).map(renderField)}
          {renderPersonalTouchFields()}
        </div>
      </details>
    </div>
  )

  const renderFormatFields = () => (
    <div className="space-y-6">
      <div className="space-y-3">
        <FormatPicker value={selectedFormat} lockedToInteractive={writingMode !== 'write'} card={liveCard}
          onChange={format => { setSelectedFormat(format); setSelectedTier('base') }} />
        {writingMode !== 'write' && <p className="text-sm text-slate-600">This writing mode uses Interactive. Go back to change modes.</p>}
      </div>

      {qualityOptions.pro && <div className="space-y-3">
        <Label className="text-lg font-bold text-[#202A3D]">Quality tier</Label>
        <div className="grid gap-3">
          <button
            type="button"
            onClick={() => setSelectedTier('base')}
            className={cn(
              "min-h-[44px] rounded-lg border p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
              selectedTier === 'base' ? "border-primary bg-primary/5" : "border-[#F1D6DF] bg-white hover:bg-[#FFF8F6]"
            )}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center font-bold text-[#202A3D]">
                  {qualityOptions.base.name}
                  {qualityOptions.base.tier === 'Premium' && <Crown className="ml-1 h-3.5 w-3.5 text-amber-500" />}
                </div>
                <div className="mt-1 text-sm text-[#6B7280]">{qualityOptions.base.description}</div>
              </div>
              {selectedTier === 'base' && <Check className="h-5 w-5 text-primary" />}
            </div>
          </button>

          {qualityOptions.pro && (
            <button
              type="button"
              onClick={() => setSelectedTier('pro')}
              className={cn(
                "min-h-[44px] rounded-lg border p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
                selectedTier === 'pro' ? "border-primary bg-primary/5" : "border-[#F1D6DF] bg-white hover:bg-[#FFF8F6]"
              )}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center font-bold text-[#202A3D]">
                    {qualityOptions.pro.name}
                    <Crown className="ml-1 h-3.5 w-3.5 text-amber-500" />
                  </div>
                  <div className="mt-1 text-sm text-[#6B7280]">
                    {selectedFormat === 'image' ? qualityOptions.pro.description : `${qualityOptions.pro.time} · Highest quality output`}
                  </div>
                </div>
                {selectedTier === 'pro' && <Check className="h-5 w-5 text-primary" />}
              </div>
            </button>
          )}
        </div>
      </div>}

      {selectedFormat === 'html' && <GeneratorSample sample={interactiveSample} onChoose={chooseInteractiveSample} />}

      {selectedFormat !== 'html' && <div className="overflow-hidden rounded-lg border border-[#F1D6DF] bg-[#FFF8F6]">
        <button
          type="button"
          onClick={() => setShowAdvancedOptions((open) => !open)}
          className="flex w-full items-start justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-white/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          <div>
            <div className="text-sm font-semibold uppercase tracking-[0.18em] text-primary">
              Optional controls
            </div>
            <div className="mt-1 text-base font-semibold text-[#202A3D]">
              {selectedFormat === 'image' ? 'Style and reference image' : 'Art direction'}
            </div>
            <p className="mt-1 text-sm text-[#6B7280]">
              Skip these for the fastest path.
            </p>
          </div>
          <ChevronDown className={cn("mt-1 h-5 w-5 text-[#6B7280] transition-transform", showAdvancedOptions && "rotate-180")} />
        </button>

        {showAdvancedOptions && (
          <div className="space-y-5 border-t border-[#F1D6DF] px-5 py-5">
            {selectedFormat === 'image' && (
              <button
                type="button"
                className="flex min-h-[44px] w-full items-center justify-between rounded-lg border border-[#F1D6DF] bg-white p-4 text-left transition-colors hover:bg-[#FFF8F6]"
                onClick={() => setStyleDialogOpen(true)}
              >
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-primary/10 p-2 text-primary">
                    <Wand2 size={18} />
                  </div>
                  <div>
                    <div className="font-bold text-[#202A3D]">Visual style</div>
                    <div className="text-xs text-[#6B7280]">
                      Image only · {selectedStyleId ? stylePresets.find(s=>s.id===selectedStyleId)?.name : 'Auto'}
                    </div>
                  </div>
                </div>
                <ChevronRight className="text-[#6B7280]" />
              </button>
            )}

            {renderField({
              name: 'design',
              label: 'Art direction',
              type: 'select',
              optional: true,
              options: ['Pastel', 'Vibrant', 'Minimalist', 'Watercolor']
            } as any)}

            {selectedFormat === 'image' && (
              <div className="space-y-2">
                <Label className="font-medium text-[#202A3D]">Reference image (optional)</Label>
                <button
                  type="button"
                  className={cn(
                    "min-h-[44px] w-full rounded-lg border-2 border-dashed border-[#F1D6DF] bg-white p-6 text-center transition-colors hover:border-primary/50",
                    uploadedRefUrls.length > 0 && "border-primary bg-primary/5"
                  )}
                  onClick={() => refPhotoInputRef.current?.click()}
                  disabled={isRefUploading || isLoading}
                >
                  <input
                    ref={refPhotoInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handleReferenceUpload}
                  />
                  {isRefUploading ? (
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-primary" />
                  ) : uploadedRefUrls.length ? (
                    <>
                      {/* Uploaded URLs may come from arbitrary storage locations. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={uploadedRefUrls[0]} alt="Reference upload preview" className="mx-auto h-20 rounded object-contain" />
                      <div className="mt-3 text-sm font-medium text-[#202A3D]">Tap to replace reference image</div>
                    </>
                  ) : (
                    <div className="space-y-2">
                      <div className="text-sm font-medium text-[#202A3D]">Upload a reference image</div>
                      <div className="text-xs text-[#6B7280]">Match a person, palette, or mood. JPG, PNG, or WebP, up to 30 MB.</div>
                    </div>
                  )}
                </button>
                {uploadedRefUrls.length > 0 && (
                  <Button type="button" variant="ghost" size="sm" disabled={isRefUploading || isLoading} onClick={() => setUploadedRefUrls([])}>
                    Remove reference image
                  </Button>
                )}
              </div>
            )}

          </div>
        )}
      </div>}
    </div>
  )

  const renderActionButtons = () => (
    <div className="flex flex-1 items-center gap-3">
      {currentStep > 1 && (
        <WarmButton variant="secondary" onClick={prevStep} className="h-12 px-5" disabled={isLoading}>Back</WarmButton>
      )}
      {currentStep < TOTAL_STEPS ? (
        <WarmButton onClick={nextStep} className="h-12 min-w-0 flex-1 px-4 text-base" disabled={isLoading}>
          {currentStep === 1 ? 'Add your words' : 'Choose a format'}
          <ArrowRight size={18} className="ml-2" />
        </WarmButton>
      ) : (
        <WarmButton onClick={handleGenerateCard} className="h-12 min-w-0 flex-1 px-4 text-base" disabled={isLoading || (selectedFormat === 'image' && isRefUploading)}>
          {isLoading ? <Loader2 className="mr-2 animate-spin" /> : <Sparkles size={18} className="mr-2" />}
          {finalActionLabel}
        </WarmButton>
      )}
    </div>
  )
  const quotaMeter = <QuotaMeter quota={quota} onUpgradeClick={() => {
    setPaywallIntent('daily_limit')
    setIsPaywallOpen(true)
  }} />

  if (!cardConfig) return <div>Invalid card type</div>

  if (isLoading || completedCard) return (
    <div id="card-maker" ref={result} className="studio-stage scroll-mt-20 rounded-[26px] border border-[#F1D6DF] shadow-[0_30px_70px_-40px_rgba(32,42,61,.45)] [overflow:clip]"
      style={{ '--stage': stageColor(sketch.palette) } as React.CSSProperties}>
      {completedCard ? <div className="grid items-center gap-8 p-5 pb-48 sm:p-10 lg:grid-cols-[.9fr_1fr] lg:gap-14">
        <div className="mx-auto w-full max-w-sm">
          <CardReveal key={completedCard.id} recipientName={recipientName} colors={sketch.palette.accents}
            celebrate={sketch.scene !== 'drafts' && sketch.scene !== 'mug'}>
            {completedCard.format === 'html' ?
              <InteractiveCard src={completedCard.url} content={completedCard.svgContent} title="Try your card" className="rounded-xl shadow-2xl max-sm:max-h-[65svh]" /> :
              <div className="overflow-hidden rounded-xl bg-white shadow-2xl"><ImageViewer alt="Your finished card" cardId={completedCard.id} cardType={finishedType}
                imgUrl={completedCard.url} isNewCard={false} svgContent={completedCard.svgContent} /></div>}
          </CardReveal>
        </div>
        <div className="space-y-5">
          <p className="font-hand text-2xl text-primary">{recipientName ? `For ${recipientName}` : 'All done'}</p>
          <h2 className="!mt-1 font-serif text-4xl font-semibold leading-[1.05] text-[#202A3D] sm:text-5xl">Your card is ready.</h2>
          <p className="max-w-md text-base leading-7 text-[#525B70]">{completedCard.format === 'html' ? 'Try the surprise, then send it or change the ending.' : 'Tap the card to see it full size, then send it.'}</p>
          <div data-bottom-bar="shown" className="fixed inset-x-0 bottom-0 z-40 bg-white p-4 shadow-[0_-12px_30px_rgba(32,42,61,.12)] sm:static sm:max-w-md sm:rounded-2xl sm:border sm:border-[#F1D6DF] sm:shadow-none">
            <CardShare key={completedCard.id} originalCardId={completedCard.id} cardType={finishedType} />
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <Link className="py-2 text-sm font-semibold text-primary underline underline-offset-4" href={`/${encodeURIComponent(finishedType)}/edit/${completedCard.id}/`}>
              {completedCard.format === 'html' ? 'Edit message or surprise' : 'Edit or download'}
            </Link>
            <button type="button" className="py-2 text-sm font-semibold text-[#525B70] underline underline-offset-4" onClick={() => setFinishedType('')}>Make another</button>
          </div>
        </div>
      </div> : <CardMaking card={liveCard} scene={sketch.scene} saved={!!imageStates[0]?.id} usualTime={selectedModel.time} />}
    </div>
  )

  return (
    <>
      <div id="card-maker" ref={generatorRootRef} onFocusCapture={() => {
        if (started.current) return
        started.current = true
        trackCard('generator_started', eventFields)
      }} className="scroll-mt-20">
        <div className="grid rounded-[26px] border border-[#F1D6DF] bg-white shadow-[0_30px_70px_-40px_rgba(32,42,61,.45)] [overflow:clip] lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]">
          <section className="flex min-w-0 flex-col">
            <div className="flex-1 p-5 sm:p-8 lg:px-10 lg:pb-8 lg:pt-9">
              <HeadingTag className="sr-only">{generatorTitle}</HeadingTag>
              <ol className="grid grid-cols-3 gap-2" aria-label="Steps">
                {STEPS.map((step, index) => {
                  const number = index + 1
                  const reached = number <= currentStep
                  return <li key={step.tab}>
                    <button type="button" disabled={number >= currentStep} aria-current={number === currentStep ? 'step' : undefined}
                      onClick={() => { setErrorToast(null); setCurrentStep(number) }}
                      className="group block w-full pb-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-4">
                      <span className="block h-1 overflow-hidden rounded-full bg-[#F3E1E5]"><span className={cn('block h-full origin-left rounded-full bg-primary transition-transform duration-500', reached ? 'scale-x-100' : 'scale-x-0')} /></span>
                      <span className={cn('mt-2.5 flex items-center gap-1.5 text-sm font-semibold', number === currentStep ? 'text-[#202A3D]' : 'text-[#6B7280]', number < currentStep && 'group-hover:text-primary')}>
                        {number < currentStep ? <Check size={14} strokeWidth={3} className="text-primary" /> : <span className="tabular-nums">{number}.</span>}{step.tab}
                      </span>
                    </button>
                  </li>
                })}
              </ol>

              <div key={currentStep} className="studio-step mt-5 sm:mt-7">
                <h3 className="font-serif text-[1.7rem] font-semibold leading-tight text-[#202A3D] sm:text-4xl">{currentStepMeta.title}</h3>
                <p className={cn("mt-2 max-w-lg text-[15px] leading-6 text-[#525B70]", currentStep === 1 && "hidden sm:block")}>{currentStepMeta.description}</p>

                {errorToast && (
                  <Alert className={cn(
                    "mt-5 border",
                    errorToast.type === 'error' && "border-red-200 bg-red-50 text-red-700",
                    errorToast.type === 'warning' && "border-amber-200 bg-amber-50 text-amber-800",
                    errorToast.type === 'info' && "border-blue-200 bg-blue-50 text-blue-800"
                  )}>
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>
                      <span className="font-semibold">{errorToast.title}.</span> {errorToast.message}
                    </AlertDescription>
                  </Alert>
                )}

                <div className="mt-5 sm:mt-7">
                  {currentStep === 1 && renderRecipientFields()}
                  {currentStep === 2 && renderMessageFields()}
                  {currentStep === 3 && renderFormatFields()}
                </div>
              </div>
            </div>

            <div className="sticky bottom-0 z-20 hidden items-center gap-5 border-t border-[#F6E6EA] bg-white/95 px-10 py-4 backdrop-blur lg:flex">
              <div className="max-w-[190px]">{quotaMeter}</div>
              {renderActionButtons()}
            </div>
          </section>

          <aside aria-label="Live card" className="studio-stage order-first border-b border-[#F1D6DF] lg:order-none lg:border-b-0 lg:border-l"
            style={{ '--stage': stageColor(sketch.palette) } as React.CSSProperties}>
            <div className="flex flex-col items-center px-5 py-4 lg:sticky lg:top-20 lg:px-10 lg:py-10">
              <div className="studio-card w-[148px] sm:w-[240px] lg:w-[min(400px,calc((100svh-250px)*5/7))]">
                <LiveCard {...liveCard} id="studio" playful />
              </div>
              <p className="mt-6 hidden font-hand text-2xl text-[#5B4650] lg:block">{playHint(sketch.scene)}</p>
              <p className="mt-1 hidden max-w-xs text-center text-sm leading-6 text-[#5B5560] lg:block">
                A live sketch. The finished card is an original, designed around these words.
              </p>
            </div>
          </aside>
        </div>

        <div data-bottom-bar={showMobileActionBar ? 'shown' : 'hidden'} className={cn("fixed inset-x-0 bottom-0 z-40 border-t border-[#F1D6DF] bg-white/95 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-2.5 backdrop-blur-xl lg:hidden", !showMobileActionBar && "hidden")}>
          <div className="mb-2">{quotaMeter}</div>
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setPreviewOpen(true)} aria-label="See the card full size" className="relative block w-[34px] shrink-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2">
              <LiveCard {...liveCard} id="thumb" still />
              <span className="absolute -bottom-1.5 -right-2 z-10 grid h-5 w-5 place-items-center rounded-full bg-[#202A3D] text-white"><Maximize2 size={10} strokeWidth={3} /></span>
            </button>
            {renderActionButtons()}
          </div>
        </div>
      </div>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-[min(92vw,420px)] rounded-2xl border-0 bg-[#FFF8F6] p-5 pt-12">
          <DialogTitle className="sr-only">Your card so far</DialogTitle>
          <DialogDescription className="order-last text-center text-sm leading-6 text-[#5B5560]">A live sketch. The finished card is an original, designed around these words.</DialogDescription>
          <LiveCard {...liveCard} id="preview" playful />
        </DialogContent>
      </Dialog>

       {/* Modals */}
       <Dialog open={showAuthDialog} onOpenChange={setShowAuthDialog}>
        <DialogContent className="max-w-[min(92vw,460px)] gap-0 overflow-hidden rounded-[22px] p-0">
          <div className="studio-stage flex justify-center pb-6 pt-8" style={{ '--stage': stageColor(sketch.palette) } as React.CSSProperties}>
            <div className="studio-card w-36 sm:w-40"><LiveCard {...liveCard} id="auth" still /></div>
          </div>
          <div className="space-y-3 p-6">
            <DialogTitle className="font-serif text-2xl leading-tight text-[#202A3D]">{recipientName && recipientName.length <= 14 ? `Sign in to make ${recipientName}’s card` : 'Sign in to make this card'}</DialogTitle>
            <DialogDescription className="text-[15px] leading-6 text-[#525B70]">
              Everything you wrote is kept. We start on the card as soon as you’re back, and save it to My Cards.
              {getCardCost(selectedFormat) === 1 && ' New here? Your first card is free.'}
            </DialogDescription>
            <Button onClick={handleLogin} disabled={isAuthLoading} className="!mt-5 h-12 w-full rounded-full text-base">
              {isAuthLoading ? <Loader2 className="animate-spin"/> : 'Continue with Google'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      
      <Paywall
        isOpen={isPaywallOpen}
        onOpenChange={setIsPaywallOpen}
        intent={paywallIntent}
        source={`card_generator_${paywallIntent}`}
        card={liveCard}
        cardsNeeded={getCardCost(selectedFormat)}
        onBeforeCheckout={() => {
          window.localStorage.setItem(PENDING_CARD_GENERATION_STORAGE_KEY, JSON.stringify(buildPendingCardGeneration({
            generatorCardType: wishCardType, cardType: currentCardType, formData: { ...formData }, customValues: { ...customValues },
            selectedSize, selectedModelId: selectedModel.id, selectedFormat, selectedStyleId, selectedTier,
            uploadedRefUrls: [...uploadedRefUrls], isPrivateCard: true, currentStep,
          })));
        }}
        onCardsEarned={() => {
          const options = pendingOptions.current;
          if (options) void runGeneration(options);
          else void refreshQuota();
        }}
      />

      {/* Style Dialog Re-implementation */}
      <Dialog open={styleDialogOpen} onOpenChange={setStyleDialogOpen}>
         <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
            <DialogHeader><DialogTitle>Choose a Style</DialogTitle></DialogHeader>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
               <div onClick={() => { setSelectedStyleId(null); setStyleDialogOpen(false); }} className="aspect-[3/4] bg-gray-100 rounded-lg flex items-center justify-center cursor-pointer border hover:border-primary">Auto</div>
               {getPresetsForFormat(selectedFormat).map(p => (
                  <div key={p.id} onClick={() => { setSelectedStyleId(p.id); setStyleDialogOpen(false); }} className="relative aspect-[3/4] rounded-lg overflow-hidden cursor-pointer group">
                     {/* Style preset samples may come from mixed remote sources. */}
                     {/* eslint-disable-next-line @next/next/no-img-element */}
                     <img src={p.sample} alt={`${p.name} style sample`} className="absolute inset-0 w-full h-full object-cover"/>
                     <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-2 text-white text-sm font-bold">{p.name}</div>
                  </div>
               ))}
            </div>
         </DialogContent>
      </Dialog>
    </>
  )
}
