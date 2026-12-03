import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useUser } from '@clerk/react';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, ChevronRight, CreditCard, LockKeyhole, Mic, PenLine, Send, ShieldCheck, Volume2, VolumeX, X } from 'lucide-react';
import {
  useGetCampusCartConfig, useGetMyParticipant, useSaveMyParticipant, useCreateShoppingRequest,
  useGetMyShoppingRequest, useRecordFunnelEvent, useSubmitParticipantFeedback, useVerifyPilotInvite,
  useStartCardSetup, useVerifyCardSetup, useConverseShoppingRequest, useGetMyCardStatus, useDisconnectMyCard,
  getGetMyParticipantQueryKey, getGetMyShoppingRequestQueryKey, getGetMyCardStatusQueryKey, getGetResearchDashboardQueryKey,
  type ParticipantProfileInputRole, type ShoppingRequest, type RequestSuggestion, type RequestDraft,
} from '@workspace/api-client-react';
import { ErrorPanel, LoadingPanel, PilotShell, SectionLabel } from '@/components/pilot-shell';

const disclosure = 'This research prototype will save your card through Stripe. No purchase or charge will be made in this session. Future purchases will require separate authorization.';
const stages = ['About you', 'Your request', 'Review'];
const emptyDraft: RequestDraft = { item: null, category: null, merchant: null, budgetCents: null, merchantDecided: false };
type ChatMessage = { role: 'user' | 'assistant'; content: string };
const greeting = 'Hi! What would you like an agent to buy for you? You can say it or type it, like “running socks under thirty dollars.”';
const money = (cents: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);

function VerifiedEmailGate({ children }: { children: ReactNode }) {
  const { user, isLoaded } = useUser();
  if (!isLoaded) return <LoadingPanel />;
  const email = user?.emailAddresses.find(e => e.emailAddress.toLowerCase().endsWith('@nd.edu') && e.verification?.status === 'verified')?.emailAddress;
  if (!email) return <ErrorPanel title="A verified @nd.edu email is required." detail="This invitation-only pilot is for Notre Dame students and staff. Add and verify your @nd.edu email in your account before continuing." />;
  return <><div className="mb-7 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><ShieldCheck size={16} className="text-[#a97d40]"/><span data-testid="text-verified-email">Signed in with verified {email}</span></div>{children}</>;
}

function RequestExperience() {
  const queryClient = useQueryClient();
  const config = useGetCampusCartConfig();
  const profile = useGetMyParticipant();
  const saved = useGetMyShoppingRequest({ query: { queryKey: getGetMyShoppingRequestQueryKey(), enabled: Boolean(profile.data?.participantId) } });
  const card = useGetMyCardStatus({ query: { queryKey: getGetMyCardStatusQueryKey(), enabled: Boolean(profile.data?.participantId) } });
  const saveProfile = useSaveMyParticipant();
  const verifyInvite = useVerifyPilotInvite();
  const createRequest = useCreateShoppingRequest();
  const converse = useConverseShoppingRequest();
  const record = useRecordFunnelEvent();
  const feedbackMutation = useSubmitParticipantFeedback();
  const startCard = useStartCardSetup();
  const verifyCard = useVerifyCardSetup();
  const disconnect = useDisconnectMyCard();
  const [step, setStep] = useState(0);
  const [role, setRole] = useState<ParticipantProfileInputRole | ''>('');
  const [narrative, setNarrative] = useState('');
  const [item, setItem] = useState('');
  const [category, setCategory] = useState('');
  const [merchant, setMerchant] = useState('');
  const [budget, setBudget] = useState('');
  const [consent, setConsent] = useState(false);
  const [suggestion, setSuggestion] = useState<RequestSuggestion | null>(null);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [draftDone, setDraftDone] = useState(false);
  const [readAloud, setReadAloud] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceNote, setVoiceNote] = useState('');
  const chatRef = useRef<ChatMessage[]>([]);
  const audioEl = useRef<HTMLAudioElement | null>(null);
  const speakToken = useRef(0);
  const awaitingConfirm = useRef(false);
  const busy = useRef(false);
  const naturalVoiceDown = useRef(false);
  const naturalVoiceWorked = useRef(false);
  const chosenBrowserVoice = useRef<SpeechSynthesisVoice | null>(null);
  const submitRef = useRef<() => void>(() => undefined);
  const draftRef = useRef<RequestDraft>(emptyDraft);
  const readAloudRef = useRef(false);
  const voiceStateRef = useRef('idle');
  const toggleVoiceRef = useRef<() => void>(() => undefined);
  const stageIndex = step === 0 ? 0 : step === 3 ? 2 : 1;
  const [interpretedFor, setInterpretedFor] = useState('');
  const [feedback, setFeedback] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [invitationRequired, setInvitationRequired] = useState(false);
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [error, setError] = useState('');
  const [localRequest, setLocalRequest] = useState<ShoppingRequest | null>(null);
  const [isNewRequest, setIsNewRequest] = useState(() => new URLSearchParams(window.location.search).get('new') === '1');
  const [voiceState, setVoiceState] = useState<'idle' | 'starting' | 'recording' | 'transcribing'>('idle');
  const recorder = useRef<MediaRecorder | null>(null);
  const monitor = useRef<{ timer: number; context: AudioContext | null } | null>(null);
  const narrativeRef = useRef('');
  const [level, setLevel] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const stream = useRef<MediaStream | null>(null);
  const upload = useRef<AbortController | null>(null);
  const recordingSession = useRef(0);
  const cardEventSent = useRef(false);
  const verifiedSession = useRef('');
  narrativeRef.current = narrative;
  readAloudRef.current = readAloud;
  voiceStateRef.current = voiceState;
  const request = localRequest || (isNewRequest ? null : saved.data?.request);

  const setNewRequestMode = (enabled: boolean) => {
    setIsNewRequest(enabled);
    const url = new URL(window.location.href);
    if (enabled) url.searchParams.set('new', '1');
    else url.searchParams.delete('new');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  };

  useEffect(() => { if (profile.data?.role && !role) setRole(profile.data.role); }, [profile.data?.role, role]);
  // Returning participants already told us who they are, so they go straight to the conversation.
  useEffect(() => { if (profile.data?.role && step === 0) setStep(1); }, [profile.data?.role, step]);
  useEffect(() => {
    if (request && !cardEventSent.current) {
      cardEventSent.current = true;
      record.mutate({ data: { eventType: 'card_step_viewed' } }, { onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetResearchDashboardQueryKey() }) });
    }
  }, [request?.id]);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get('session_id');
    if (!sessionId || sessionId.length < 8 || verifiedSession.current === sessionId) return;
    verifiedSession.current = sessionId;
    verifyCard.mutate({ data: { sessionId } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetMyCardStatusQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetMyParticipantQueryKey() });
        window.history.replaceState({}, '', window.location.pathname);
      },
      onError: () => setError('We could not verify the card setup. Please check your status or try again.'),
    });
  }, []);
  const stopMonitor = () => {
    if (monitor.current) { window.clearInterval(monitor.current.timer); monitor.current.context?.close().catch(() => undefined); monitor.current = null; }
    setLevel(0);
  };
  const stopTracks = () => {
    stopMonitor(); stream.current?.getTracks().forEach(track => track.stop()); stream.current = null; };
  const cancelVoice = () => {
    recordingSession.current++;
    upload.current?.abort();
    upload.current = null;
    if (recorder.current) {
      recorder.current.onstop = null;
      if (recorder.current.state !== 'inactive') recorder.current.stop();
      recorder.current = null;
    }
    stopTracks();
    setVoiceState('idle');
  };
  useEffect(() => () => {
    recordingSession.current++;
    upload.current?.abort();
    if (recorder.current) {
      recorder.current.onstop = null;
      if (recorder.current.state !== 'inactive') recorder.current.stop();
    }
    stream.current?.getTracks().forEach(track => track.stop());
  }, []);
  const stopSpeaking = () => {
    speakToken.current++;
    audioEl.current?.pause();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    setSpeaking(false);
  };
  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;
  // Phones only allow audio that starts from a tap, so the first tap "unlocks" one shared audio element.
  const unlockAudio = () => {
    const audio = audioEl.current ?? new Audio();
    audioEl.current = audio;
    audio.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
    audio.play().catch(() => undefined);
  };
  // Fetches the spoken version first and returns a function that starts playing it. That lets the
  // caller show the text at the same moment the voice starts, so the two never drift apart.
  const prepareSpeech = async (text: string, listenAfter: boolean): Promise<() => void> => {
    const token = ++speakToken.current;
    let finished = false;
    const finish = () => {
      if (finished || token !== speakToken.current) return;
      finished = true;
      setSpeaking(false);
      // A very short pause so the microphone does not pick up the tail of the assistant's own voice.
      if (listenAfter && readAloudRef.current) window.setTimeout(() => { if (voiceStateRef.current === 'idle' && readAloudRef.current && token === speakToken.current) toggleVoiceRef.current(); }, 150);
    };
    const browserVoice = () => {
      if (token !== speakToken.current) return;
      if (!canSpeak) { setVoiceNote('This browser can’t speak out loud. Use the text below or try Safari or Chrome.'); finish(); return; }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      // Pick the device voice once and keep it, so the assistant never changes voice mid-conversation.
      if (!chosenBrowserVoice.current) {
        const voices = window.speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith('en'));
        const preferred = [/premium|enhanced|natural|neural/i, /samantha|ava|allison|zoe|aria|jenny|google us english|google uk english female/i];
        chosenBrowserVoice.current = preferred.map(pattern => voices.find(v => pattern.test(v.name))).find(Boolean) ?? voices.find(v => v.lang === 'en-US' && v.localService === false) ?? voices.find(v => v.lang === 'en-US') ?? null;
      }
      if (chosenBrowserVoice.current) utterance.voice = chosenBrowserVoice.current;
      utterance.rate = 1.03;
      utterance.onend = finish;
      utterance.onerror = finish;
      window.speechSynthesis.speak(utterance);
      // Some phones never fire the end event, so do not wait forever.
      window.setTimeout(finish, 5000 + text.length * 110);
    };
    // One voice per conversation: if the natural voice has already spoken, a later hiccup never swaps in the device voice.
    const fallBack = () => { if (naturalVoiceWorked.current) { setSpeaking(false); finish(); } else browserVoice(); };
    if (naturalVoiceDown.current) {
      return () => { if (token !== speakToken.current) return; setSpeaking(true); browserVoice(); };
    }
    try {
      const fetchSpeech = () => fetch('/api/campus-cart/requests/speech', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }), credentials: 'same-origin',
      });
      let response = await fetchSpeech();
      if (!response.ok && naturalVoiceWorked.current) response = await fetchSpeech();
      if (!response.ok) {
        const detail: { detail?: string } | null = await response.json().catch(() => null);
        if ((response.status === 502 || response.status === 503) && !naturalVoiceWorked.current) naturalVoiceDown.current = true;
        throw new Error(`error ${response.status}${detail?.detail ? `: ${detail.detail}` : ''}`);
      }
      const blob = await response.blob();
      const audio = audioEl.current ?? new Audio();
      audioEl.current = audio;
      return () => {
        if (token !== speakToken.current) return;
        setSpeaking(true);
        audio.src = URL.createObjectURL(blob);
        audio.onended = finish;
        audio.onerror = fallBack;
        audio.play().then(() => { naturalVoiceWorked.current = true; setVoiceNote(''); }).catch(failure => {
          if (!naturalVoiceWorked.current) setVoiceNote(`The natural voice is blocked (${failure instanceof Error ? failure.message : 'unknown'}), so I’m using your device’s voice. Check your volume and silent switch.`);
          fallBack();
        });
      };
    } catch (failure) {
      return () => {
        if (token !== speakToken.current) return;
        setSpeaking(true);
        if (!naturalVoiceWorked.current) setVoiceNote(`The natural voice isn’t available (${failure instanceof Error ? failure.message : 'unknown'}). I’ll use your device’s voice for the rest of this session.`);
        fallBack();
      };
    }
  };
  const speak = async (text: string, listenAfter: boolean) => {
    if (!readAloudRef.current) return;
    (await prepareSpeech(text, listenAfter))();
  };
  const startVoiceMode = () => {
    unlockAudio();
    setError('');
    readAloudRef.current = true;
    setReadAloud(true);
    setVoiceNote('');
    // Ask the server to prepare the questions that never change, so they play with no wait.
    if (!naturalVoiceDown.current) ['Okay, what should I change?', 'Do you have a store in mind? You can say no preference.', 'What would you like me to get?'].forEach(text => {
      fetch('/api/campus-cart/requests/speech', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }), credentials: 'same-origin' }).catch(() => undefined);
    });
    speak(chatRef.current.length ? 'I’m listening.' : 'Hi! What would you like me to get?', true);
  };
  const stopVoiceMode = () => {
    readAloudRef.current = false;
    setReadAloud(false);
    awaitingConfirm.current = false;
    cancelVoice();
    stopSpeaking();
  };
  const applyDraft = (draft: RequestDraft, source: 'ai' | 'rules', text: string) => {
    setSuggestion({ item: draft.item, category: draft.category, merchant: draft.merchant, budgetCents: draft.budgetCents, clarification: null, source });
    setInterpretedFor(text);
    setItem(draft.item ?? ''); setCategory(draft.category ?? ''); setMerchant(draft.merchant ?? '');
    setBudget(draft.budgetCents != null ? (draft.budgetCents / 100).toFixed(2) : '');
  };
  const sendUser = (text: string, viaVoice = false) => {
    const clean = text.trim().slice(0, 400);
    if (converse.isPending || busy.current) return;
    if (!clean) { setError('Describe what you need to continue.'); return; }
    stopSpeaking();
    if (viaVoice) { readAloudRef.current = true; setReadAloud(true); }
    const messages: ChatMessage[] = [...chatRef.current, { role: 'user', content: clean }];
    chatRef.current = messages; setChat(messages); setChatInput(''); setError('');
    if (awaitingConfirm.current) {
      awaitingConfirm.current = false;
      const yes = /^\W*(yes|yeah|yep|yup|sure|send( it)?|correct|that'?s (right|correct)|ok(ay)?|go ahead|do it|looks good)\b/i.test(clean);
      const no = /^\W*(no|nope|wrong|change|not quite|wait)\b/i.test(clean) && clean.split(/\s+/).length <= 3;
      if (yes) { submitRef.current(); return; }
      if (no) {
        const reply = 'Okay, what should I change?';
        const next: ChatMessage[] = [...messages, { role: 'assistant', content: reply }];
        chatRef.current = next; setChat(next); setDraftDone(false); speak(reply, true);
        return;
      }
    }
    setDraftDone(false);
    const userText = messages.filter(m => m.role === 'user').map(m => m.content).join(' / ').slice(0, 240);
    setNarrative(userText);
    busy.current = true;
    converse.mutate({ data: { messages: messages.slice(-24), draft: draftRef.current } }, {
      onSuccess: async turn => {
        const voice = readAloudRef.current;
        // In voice mode the screen shows exactly what is spoken: the order read back and a question.
        const price = `$${((turn.draft.budgetCents ?? 0) / 100).toFixed(2)}`;
        const shown = turn.done && voice
          ? `Got it: ${turn.draft.item}, up to ${price}${turn.draft.merchant ? ` from ${turn.draft.merchant}` : ''}. Should I send it?`
          : turn.reply;
        const start = voice ? await prepareSpeech(shown, !turn.done || voice) : null;
        draftRef.current = turn.draft;
        awaitingConfirm.current = turn.done && voice;
        const next: ChatMessage[] = [...chatRef.current, { role: 'assistant', content: shown }];
        chatRef.current = next; setChat(next);
        applyDraft(turn.draft, turn.source, userText);
        setDraftDone(turn.done);
        busy.current = false;
        start?.();
      },
      onError: failure => {
        busy.current = false;
        applySuggestion(null, userText);
        setStep(2);
        setError(`The assistant is unavailable right now${failure?.status ? ` (error ${failure.status})` : ''}, so please fill in the details yourself. Nothing has been recorded.`);
      },
    });
  };
  const toggleVoice = async () => {
    if (!config.data?.audioEnabled) return;
    if (voiceState === 'recording') { recorder.current?.stop(); setVoiceState('transcribing'); return; }
    if (voiceState !== 'idle') return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Recording isn’t supported in this browser. You can type your request instead.'); return;
    }
    stopSpeaking();
    setVoiceState('starting');
    setError('');
    const session = ++recordingSession.current;
    try {
      // In voice mode the microphone stays open between turns, so the start of an answer is never clipped by a slow mic start.
      const reusable = readAloudRef.current && stream.current && stream.current.getAudioTracks().some(track => track.readyState === 'live') ? stream.current : null;
      const media = reusable ?? await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (session !== recordingSession.current) { media.getTracks().forEach(track => track.stop()); return; }
      stream.current = media;
      const mimeType = ['audio/webm', 'audio/mp4', 'audio/ogg'].find(type => MediaRecorder.isTypeSupported(type));
      if (!mimeType) throw new Error('Unsupported recording format');
      const instance = new MediaRecorder(media, { mimeType });
      const chunks: Blob[] = [];
      instance.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      instance.onerror = () => {
        instance.onstop = null;
        stopTracks();
        recorder.current = null;
        setVoiceState('idle');
        setError('Recording stopped unexpectedly. You can type your request instead.');
      };
      instance.onstop = async () => {
        if (readAloudRef.current) stopMonitor(); else stopTracks();
        recorder.current = null;
        if (session !== recordingSession.current) return;
        const audio = new Blob(chunks, { type: mimeType });
        if (!audio.size || audio.size > 10 * 1024 * 1024) {
          setError(audio.size ? 'Recording is too large. Please record a shorter request or type it.' : 'No audio was captured. Please try again or type your request.');
          setVoiceState('idle');
          return;
        }
        const controller = new AbortController();
        upload.current = controller;
        try {
          const response = await fetch('/api/campus-cart/requests/transcription', {
            method: 'POST', headers: { 'Content-Type': mimeType }, body: audio,
            credentials: 'same-origin', signal: controller.signal,
          });
          if (!response.ok) throw new Error('Transcription failed');
          const result: { text: string } = await response.json();
          if (!controller.signal.aborted && session === recordingSession.current) {
            const heard = result.text.trim();
            const words = (text: string) => text.toLowerCase().replace(/[^a-z0-9$ ]+/g, ' ').split(/\s+/).filter(Boolean);
            const lastSpoken = new Set(words([...chatRef.current].reverse().find(m => m.role === 'assistant')?.content ?? greeting));
            const heardWords = words(heard);
            const echo = heardWords.length >= 4 && heardWords.filter(w => lastSpoken.has(w)).length / heardWords.length >= 0.7;
            if (echo) setVoiceNote('I think I heard my own voice, so I ignored it. Tap “Tap to answer” and speak after I finish, or lower the volume.');
            else sendUser(heard, true);
          }
        } catch {
          if (!controller.signal.aborted && session === recordingSession.current) setError('We couldn’t transcribe that recording. Please try again or type your request.');
        } finally {
          if (!controller.signal.aborted && session === recordingSession.current) setVoiceState('idle');
          if (upload.current === controller) upload.current = null;
        }
      };
      recorder.current = instance;
      instance.start();
      setVoiceState('recording');
      setSeconds(0);
      // Stop by itself after a pause once the person has spoken, so no second tap is needed.
      const stopNow = () => { if (instance.state !== 'inactive') { instance.stop(); setVoiceState('transcribing'); } };
      try {
        const context = new AudioContext();
        const analyser = context.createAnalyser();
        analyser.fftSize = 512;
        context.createMediaStreamSource(media).connect(analyser);
        const samples = new Uint8Array(analyser.fftSize);
        let heardSpeech = false, quietSince = Date.now();
        const startedAt = Date.now();
        // Measure the room's background noise for the first moments, so quiet voices still count as speech.
        let floor = 0.012, calibrating = true;
        const timer = window.setInterval(() => {
          analyser.getByteTimeDomainData(samples);
          const rms = Math.sqrt(samples.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0) / samples.length);
          setLevel(Math.min(1, rms * 6));
          setSeconds(Math.floor((Date.now() - startedAt) / 1000));
          if (calibrating && Date.now() - startedAt < 300) floor = Math.min(0.016, Math.max(0.005, rms));
          else calibrating = false;
          if (rms > Math.max(0.018, floor * 2.5)) { heardSpeech = true; quietSince = Date.now(); }
          if (!heardSpeech && Date.now() - startedAt > 10000) { cancelVoice(); setError('I didn’t hear anything. Tap the microphone to try again, or type it instead.'); return; }
          if ((heardSpeech && Date.now() - quietSince > 1100) || Date.now() - startedAt > 45000) { stopNow(); }
        }, 100);
        monitor.current = { timer, context };
      } catch { /* silence detection is optional; the person can still tap to stop */ }
    } catch {
      if (session !== recordingSession.current) return;
      stopTracks();
      setVoiceState('idle');
      setError('Microphone access or recording is unavailable. You can type your request instead.');
    }
  };
  toggleVoiceRef.current = () => { void toggleVoice(); };
  const nextFromRole = () => {
    if (saveProfile.isPending || verifyInvite.isPending) return;
    if (!role) { setError('Choose student or staff to continue.'); return; }
    setError('');
    if (isNewRequest && profile.data?.role === role) {
      setStep(1);
      return;
    }
    saveProfile.mutate({ data: { role, ...(inviteCode.trim() ? { inviteCode: inviteCode.trim() } : {}) } }, {
      onSuccess: () => { queryClient.invalidateQueries({ queryKey: getGetMyParticipantQueryKey() }); setStep(1); },
      onError: failure => {
        if (failure.status === 403) setInvitationRequired(true);
        const data: unknown = failure.data;
        setError(data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
          ? data.error
          : 'We could not save your role. Please try again.');
      },
    });
  };
  const applySuggestion = (next: RequestSuggestion | null, text: string) => {
    setSuggestion(next);
    setInterpretedFor(next ? text : '');
    setItem(next?.item ?? (next ? '' : text.slice(0, 240)));
    setCategory(next?.category ?? '');
    setMerchant(next?.merchant ?? '');
    setBudget(next?.budgetCents != null ? (next.budgetCents / 100).toFixed(2) : '');
  };
  const clearSuggestions = () => { setItem(''); setCategory(''); setMerchant(''); setBudget(''); setSuggestion(null); setInterpretedFor(''); };
  const sameAsSuggestion = (field: 'item' | 'category' | 'merchant' | 'budget') => {
    if (!suggestion) return false;
    if (field === 'budget') return suggestion.budgetCents != null && Math.round(Number(budget) * 100) === suggestion.budgetCents;
    const suggested = suggestion[field]; const current = { item, category, merchant }[field];
    return Boolean(suggested) && current.trim() === suggested!.trim();
  };
  const editedSuggestion = Boolean(suggestion) && !(['item', 'category', 'merchant', 'budget'] as const).every(field => {
    if (field === 'budget') return suggestion!.budgetCents == null ? !budget.trim() : sameAsSuggestion('budget');
    return suggestion![field] ? sameAsSuggestion(field) : !{ item, category, merchant }[field].trim();
  });
  const stillVague = Boolean(suggestion?.clarification) && sameAsSuggestion('item');
  const sourceLabel = suggestion?.source === 'ai' ? 'AI-suggested' : suggestion?.source === 'rules' ? 'Simple text-matching suggestion' : 'Typed by you';
  const tag = (field: 'item' | 'category' | 'merchant' | 'budget') => sameAsSuggestion(field) ? <span className="ml-2 rounded-full bg-[#e8dbc2] px-2 py-0.5 text-[10px] font-bold text-primary">Suggested</span> : null;
  const toReview = (event: FormEvent) => {
    event.preventDefault();
    const amount = Number(budget);
    if (!item.trim() || !category.trim() || !Number.isFinite(amount) || amount < .01 || amount > 1000000 || !/^\d+(\.\d{1,2})?$/.test(budget)) {
      setError('Add an item, category, and a valid maximum total budget.'); return;
    }
    setError(''); setStep(3);
  };
  const submitRequest = () => {
    setError('');
    createRequest.mutate({ data: { item: item.trim(), category: category.trim(), merchant: merchant.trim() || null, budgetCents: Math.round(Number(budget) * 100), narrative: narrative.trim() || null, extractionSource: suggestion ? suggestion.source : 'manual', editedSuggestion } }, {
      onSuccess: data => {
        setLocalRequest(data);
        setNewRequestMode(false);
        queryClient.invalidateQueries({ queryKey: getGetMyShoppingRequestQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetMyParticipantQueryKey() });
        queryClient.invalidateQueries({ queryKey: getGetResearchDashboardQueryKey() });
      },
      onError: () => setError('Your request was not recorded. Please try again. No order was placed.'),
    });
  };
  submitRef.current = submitRequest;
  useEffect(() => { if (request?.id && readAloudRef.current) speak('Done. Your request is recorded. No order was placed.', false); }, [request?.id]);
  const startNewRequest = () => {
    cancelVoice();
    setLocalRequest(null);
    setNewRequestMode(true);
    setStep(profile.data?.role ? 1 : 0);
    setRole(profile.data?.role ?? '');
    setNarrative('');
    chatRef.current = []; draftRef.current = emptyDraft; setChat([]); setChatInput(''); setDraftDone(false); stopSpeaking();
    setSuggestion(null);
    setInterpretedFor('');
    setItem('');
    setCategory('');
    setMerchant('');
    setBudget('');
    setConsent(false);
    setFeedback('');
    setFeedbackSent(false);
    setError('');
    cardEventSent.current = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const beginCard = () => {
    if (!consent || !config.data?.cardSetupEnabled) return;
    setError('');
    startCard.mutate(undefined, {
      onSuccess: result => { window.location.assign(result.url); },
      onError: () => setError('Card setup could not be started. Your request is still recorded; no order was placed.'),
    });
  };
  const removeCard = () => {
    if (!window.confirm('Disconnect your test-mode card from this pilot?')) return;
    disconnect.mutate(undefined, {
      onSuccess: () => { queryClient.invalidateQueries({ queryKey: getGetMyCardStatusQueryKey() }); queryClient.invalidateQueries({ queryKey: getGetMyParticipantQueryKey() }); },
      onError: () => setError('We could not disconnect the card right now. Please try again.'),
    });
  };
  const submitFeedback = (event: FormEvent) => {
    event.preventDefault();
    if (!feedback.trim()) return;
    feedbackMutation.mutate({ data: { feedback: feedback.trim() } }, { onSuccess: () => { setFeedbackSent(true); setFeedback(''); queryClient.invalidateQueries({ queryKey: getGetResearchDashboardQueryKey() }); }, onError: () => setError('Feedback was not sent. Please try again.') });
  };
  if (config.isLoading || profile.isLoading || saved.isLoading) return <LoadingPanel />;
  const newParticipant = profile.isError && profile.error?.status === 401;
  if (config.isError || (profile.isError && !newParticipant) || saved.isError) return <div className="space-y-5"><ErrorPanel title="We couldn’t open your pilot space." detail="Your invitation may have expired. Re-enter your code below, or try loading again." onRetry={() => { config.refetch(); profile.refetch(); if (profile.data) saved.refetch(); }}/><form className="rounded-[24px] border border-border bg-card p-6" onSubmit={event => { event.preventDefault(); verifyInvite.mutate({ data: { inviteCode: inviteCode.trim() } }, { onSuccess: () => { setError(''); profile.refetch(); }, onError: () => setError('That invitation code could not be verified.') }); }}><label htmlFor="invite-retry" className="label">Renew pilot access</label><div className="flex flex-col gap-3 sm:flex-row"><input id="invite-retry" data-testid="input-renew-invite" className="field" value={inviteCode} onChange={event => setInviteCode(event.target.value)} placeholder="Invitation code" maxLength={128}/><button data-testid="button-renew-invite" className="btn-primary shrink-0" disabled={!inviteCode.trim() || verifyInvite.isPending}>{verifyInvite.isPending ? 'Checking…' : 'Verify code'}</button></div>{error && <p role="alert" data-testid="status-renew-invite-error" className="mt-3 text-sm text-destructive">{error}</p>}</form></div>;
  const supported = merchant.trim() && config.data?.supportedMerchants.some(m => m.toLowerCase() === merchant.trim().toLowerCase());
  return <div className="page-enter grid gap-12 lg:grid-cols-[265px_minmax(0,1fr)] lg:gap-20">
    <aside className="lg:pt-3">
      <SectionLabel>YOUR PILOT SPACE</SectionLabel>
      <h1 className="display text-4xl md:text-5xl">{request ? 'Your request, received.' : 'Let’s make this simple.'}</h1>
      <p className="mt-5 text-sm leading-relaxed text-muted-foreground">{request ? 'Your input is part of this study. Nothing has been purchased.' : 'One thoughtful request at a time. You can check everything before submitting.'}</p>
      {!request && <div className="mt-9 flex gap-1.5 lg:flex-col lg:gap-0">{stages.map((stage, index) => <div key={stage} className={`flex flex-1 items-center gap-3 rounded-xl px-2 py-2 text-xs font-semibold lg:flex-none lg:px-3 lg:py-3 ${stageIndex === index ? 'bg-[#e8dbc2] text-primary' : 'text-muted-foreground'}`}><span className={`grid size-6 shrink-0 place-items-center rounded-full text-[10px] ${index < stageIndex ? 'bg-primary text-primary-foreground' : stageIndex === index ? 'border border-primary text-primary' : 'border border-border'}`}>{index < stageIndex ? <Check size={12}/> : index + 1}</span><span className="hidden sm:inline">{stage}</span></div>)}</div>}
      <div className="mt-7 rounded-2xl border border-[#d9c497] bg-[#f3e8d1]/60 p-4 text-xs leading-relaxed text-[#695638]"><span className="mono mb-2 block text-[9px] font-bold">RESEARCH, NOT RETAIL</span>TEST MODE. No order or charge will be made in this session.</div>
    </aside>
    <div className="min-w-0">
      <VerifiedEmailGate>
        {error && <div role="alert" data-testid="status-request-error" className="mb-5 flex items-start gap-3 rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-sm text-destructive"><X size={17} className="shrink-0"/>{error}</div>}
        {request ? <div className="space-y-7">
          <div>
            <button type="button" data-testid="button-new-request" onClick={startNewRequest} className="btn-primary lift">
              <ArrowLeft size={17}/> Start a new request
            </button>
            <p className="mt-3 text-xs text-muted-foreground">Return to the first step. Your previous request stays recorded.</p>
          </div>
          <div className="rounded-[26px] border border-[#c9d4c9] bg-[#e9efe6] p-6 sm:p-9"><span className="mb-6 grid size-12 place-items-center rounded-full bg-[#d3e2d3] text-[#38644a]"><CheckCircle2 size={24}/></span><SectionLabel>SUBMISSION CONFIRMED</SectionLabel><h2 data-testid="status-request-received" className="display text-4xl sm:text-5xl">Request received—no order placed.</h2><p className="mt-4 max-w-xl text-sm leading-relaxed text-[#536b5a]">Thank you. We recorded your request for this research pilot. This is not an order confirmation and no payment has been taken.</p></div>
          {request.supportStatus === 'unsupported' && <div data-testid="status-unsupported-merchant" className="rounded-2xl border border-[#dbbc7d] bg-[#f7ecd2] p-5 text-sm font-semibold text-[#745823]">We can’t purchase from this merchant yet. Your request has been recorded.</div>}
          <div className="rounded-[26px] border border-border bg-card p-6 sm:p-8"><div className="flex items-center justify-between gap-3"><h3 className="display text-2xl">Your recorded request</h3><span className="mono text-[9px] text-muted-foreground">REQUEST ONLY</span></div><div className="mt-6 grid gap-5 border-t border-border pt-5 sm:grid-cols-2">{[...(request.narrative ? [['Your words', `“${request.narrative}”`]] : []), ['Item', request.item], ['Category', request.category], ['Preferred merchant', request.merchant || 'Not specified'], ['Maximum total, including taxes & fees', money(request.budgetCents)]].map(([label, value]) => <div key={label}><span className="text-xs text-muted-foreground">{label}</span><p data-testid={`text-request-${label.toLowerCase().replace(/[^a-z]+/g, '-')}`} className="mt-1 font-semibold">{value}</p></div>)}</div></div>
          <div className="rounded-[26px] border border-border bg-card p-6 sm:p-8"><div className="mb-5 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-[#e8dbc2] text-primary"><CreditCard size={20}/></span><div><h3 className="font-bold">Optional card setup</h3><p className="text-xs text-muted-foreground">Separate from your recorded request</p></div></div>
            <p className="text-sm leading-relaxed text-muted-foreground">{disclosure}</p>
            {card.data?.status === 'connected' ? <div className="mt-6 flex flex-wrap items-center gap-4"><span data-testid="status-card-connected" className="flex items-center gap-2 text-sm font-bold text-[#38644a]"><ShieldCheck size={18}/> Test-mode card connected</span><button data-testid="button-disconnect-card" className="text-sm font-semibold text-destructive underline underline-offset-4" disabled={disconnect.isPending} onClick={removeCard}>{disconnect.isPending ? 'Disconnecting…' : 'Disconnect card'}</button></div> : <><label className="mt-6 flex cursor-pointer items-start gap-3 rounded-2xl border border-border bg-background p-4 text-sm leading-relaxed"><input data-testid="checkbox-stripe-consent" type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-1 size-4 accent-[#173657]"/><span>I understand the Stripe test-mode card disclosure above and explicitly consent to starting card setup.</span></label><button data-testid="button-start-card-setup" disabled={!consent || !config.data?.cardSetupEnabled || startCard.isPending} onClick={beginCard} className="btn-primary lift mt-4 w-full sm:w-auto">{startCard.isPending ? 'Opening Stripe…' : 'Continue to Stripe test mode'} <ArrowRight size={16}/></button>{!config.data?.cardSetupEnabled && <p data-testid="status-card-unavailable" className="mt-3 text-xs text-muted-foreground">Card setup is currently unavailable for this pilot. Your request has still been recorded; no card is needed.</p>}{card.data?.status === 'setup_pending' && <p data-testid="status-card-pending" className="mt-3 text-xs text-muted-foreground">Your card setup is pending verification. No purchase was made.</p>}</>}
          </div>
          <div className="rounded-[26px] border border-border bg-card p-6 sm:p-8"><h3 className="display text-2xl">One last thought?</h3><p className="mt-2 text-sm text-muted-foreground">Optional feedback about the experience or card-connection step helps us improve this pilot.</p>{feedbackSent ? <p data-testid="status-feedback-sent" className="mt-5 text-sm font-bold text-[#38644a]">Feedback received. Thank you for helping us learn.</p> : <form onSubmit={submitFeedback} className="mt-5"><textarea data-testid="input-feedback" className="field min-h-28 resize-y" maxLength={1200} placeholder="What felt clear? What could be better?" value={feedback} onChange={e => setFeedback(e.target.value)}/><button data-testid="button-submit-feedback" disabled={!feedback.trim() || feedbackMutation.isPending} className="btn-outline lift mt-3">{feedbackMutation.isPending ? 'Sending…' : 'Send feedback'} <ArrowRight size={15}/></button></form>}</div>
        </div> : <div className="rounded-[28px] border border-border bg-card p-6 shadow-[0_22px_55px_-45px_rgba(25,55,86,.42)] sm:p-10">
          <div className="mb-9 flex items-center justify-between border-b border-border pb-6"><span className="mono text-[10px] font-bold text-[#a0753e]">STEP 0{stageIndex + 1} / 03</span><span className="text-xs text-muted-foreground">{stages[stageIndex]}</span></div>
           {step === 0 && <div className="page-enter">
             <SectionLabel>FIRST, A LITTLE ABOUT YOU</SectionLabel>
             <h2 className="display text-4xl sm:text-5xl">How are you part of campus?</h2>
             <p className="mt-4 text-sm leading-relaxed text-muted-foreground">We only ask this to understand whose needs the pilot represents.</p>
             <div className="mt-8 grid gap-3 sm:grid-cols-2">
               {(['student', 'staff'] as const).map(option => <button key={option} data-testid={`button-role-${option}`} onClick={() => { setRole(option); setError(''); }} className={`lift flex items-center justify-between rounded-2xl border p-5 text-left font-semibold capitalize ${role === option ? 'border-primary bg-[#e8dbc2]/60 text-primary' : 'border-border bg-background'}`}>
                 {option}<span className={`grid size-6 place-items-center rounded-full border ${role === option ? 'border-primary bg-primary text-primary-foreground' : 'border-border'}`}>{role === option && <Check size={14}/>}</span>
               </button>)}
             </div>
             {(newParticipant || invitationRequired) && <form className="mt-7" onSubmit={event => { event.preventDefault(); if (!inviteCode.trim()) return; verifyInvite.mutate({ data: { inviteCode: inviteCode.trim() } }, { onSuccess: () => setError(''), onError: () => setError('That invitation code could not be verified.') }); }}>
               <label htmlFor="invite-onboarding" className="label">Invitation code</label>
               <div className="flex gap-2">
                 <input id="invite-onboarding" data-testid="input-onboarding-invite" className="field" value={inviteCode} onChange={event => setInviteCode(event.target.value)} maxLength={128} placeholder="Enter or renew your code"/>
                 <button type="submit" className="btn-outline shrink-0" disabled={!inviteCode.trim() || verifyInvite.isPending}>{verifyInvite.isPending ? 'Checking…' : 'Verify code'}</button>
               </div>
               <p className="mt-2 text-xs text-muted-foreground">Enter your invitation code, then select Continue. You don’t need to verify separately.</p>
             </form>}
             <button data-testid="button-next-role" onClick={nextFromRole} disabled={saveProfile.isPending} className="btn-primary lift mt-9 w-full sm:w-auto">{saveProfile.isPending ? 'Saving…' : 'Continue'} <ArrowRight size={17}/></button>
           </div>}
           {step === 1 && <div className="page-enter"><SectionLabel>TELL US WHAT YOU NEED</SectionLabel><h2 className="display text-4xl sm:text-5xl">What can I get for you?</h2><p className="mt-4 text-sm leading-relaxed text-muted-foreground">Just talk or type. I’ll ask for anything I’m missing, and you’ll check everything before it’s sent.</p>
             {config.data?.audioEnabled && (readAloud ? <div data-testid="panel-voice-mode" className="mt-7 rounded-[24px] border border-primary/30 bg-primary px-6 py-7 text-center text-primary-foreground"><p role="status" data-testid="status-voice-mode" className="display text-3xl">{voiceState === 'recording' ? 'Listening…' : voiceState === 'transcribing' ? 'Got it…' : converse.isPending ? 'Thinking…' : speaking ? 'Speaking…' : voiceState === 'starting' ? 'Starting the microphone…' : 'Your turn'}</p><p className="mt-2 text-xs text-primary-foreground/75">Talk naturally. Pause when you’re done. Say “yes” to send it at the end.</p>{voiceNote && <p data-testid="status-voice-note" className="mt-3 text-xs text-primary-foreground/90">{voiceNote}</p>}<div className="mt-5 flex flex-wrap justify-center gap-3">{voiceState === 'idle' && !speaking && !converse.isPending && <button type="button" data-testid="button-voice-answer" onClick={toggleVoice} className="inline-flex items-center gap-2 rounded-full bg-primary-foreground px-5 py-3 text-sm font-bold text-primary"><Mic size={17}/> Tap to answer</button>}<button type="button" data-testid="button-stop-voice-mode" onClick={stopVoiceMode} className="inline-flex items-center gap-2 rounded-full border border-primary-foreground/40 px-5 py-3 text-sm font-semibold"><VolumeX size={16}/> Stop voice mode</button></div></div> : <div className="mt-7"><button type="button" data-testid="button-start-voice-order" onClick={startVoiceMode} className="btn-primary lift flex w-full items-center justify-center gap-3 !min-h-20 text-lg"><Mic size={26}/> Tap to order by voice</button><p className="mt-3 text-center text-xs leading-relaxed text-muted-foreground">I’ll ask you questions out loud and listen for your answers, so you don’t have to look at the screen.</p></div>)}
             <div data-testid="chat-thread" aria-live="polite" className="mt-8 space-y-3">
               {[{ role: 'assistant' as const, content: greeting }, ...chat].map((message, index) => <div key={index} data-testid={`chat-${message.role}-${index}`} className={message.role === 'assistant' ? 'mr-auto max-w-[88%] rounded-2xl rounded-bl-sm bg-[#e8dbc2]/70 px-4 py-3 text-sm leading-relaxed' : 'ml-auto max-w-[88%] rounded-2xl rounded-br-sm bg-primary px-4 py-3 text-sm leading-relaxed text-primary-foreground'}>{message.content}</div>)}
               {converse.isPending && <div role="status" className="mr-auto max-w-[88%] rounded-2xl rounded-bl-sm bg-[#e8dbc2]/70 px-4 py-3 text-sm text-muted-foreground">Thinking…</div>}
             </div>
             {draftDone && !converse.isPending && <div data-testid="panel-chat-done" className="mt-5 rounded-2xl border border-[#c9d4c9] bg-[#e9efe6] p-5"><p className="text-sm font-semibold text-[#38644a]">I have everything I need.</p><div className="mt-4 flex flex-wrap items-center gap-4"><button data-testid="button-review-chat" onClick={() => { setError(''); setStep(3); }} className="btn-primary lift">Review and send <ArrowRight size={17}/></button><button data-testid="button-edit-details-chat" onClick={() => { setError(''); setStep(2); }} className="text-sm font-semibold text-muted-foreground underline underline-offset-4">Edit details myself</button></div><p className="mt-3 text-xs text-muted-foreground">Something wrong? Just tell me what to change, below.</p></div>}
             <div className="mt-7 rounded-[22px] border border-border bg-background p-4">
               <div className="flex items-center gap-3">
                 {config.data?.audioEnabled && <button data-testid="button-voice-input" type="button" aria-label={voiceState === 'recording' ? 'Stop recording' : 'Start recording'} disabled={voiceState === 'starting' || voiceState === 'transcribing' || converse.isPending} onClick={toggleVoice} className={`relative grid size-16 shrink-0 place-items-center rounded-full text-primary-foreground shadow-md transition-transform active:scale-95 disabled:opacity-60 ${voiceState === 'recording' ? 'bg-destructive' : 'bg-primary'}`}>{voiceState === 'recording' && <span aria-hidden className="absolute inset-0 rounded-full bg-destructive/40" style={{ transform: `scale(${1 + level * 0.6})`, transition: 'transform 100ms' }}/>}<span className="relative">{voiceState === 'recording' ? <span className="block size-5 rounded-sm bg-primary-foreground"/> : <Mic size={26}/>}</span></button>}
                 <form className="flex min-w-0 flex-1 items-center gap-2" onSubmit={event => { event.preventDefault(); sendUser(chatInput); }}>
                   <label htmlFor="narrative" className="sr-only">Type your answer</label>
                   <input id="narrative" data-testid="input-request-narrative" value={chatInput} onChange={event => setChatInput(event.target.value)} className="field min-w-0 flex-1" placeholder={chat.length ? 'Type your answer…' : 'Or type it here…'} maxLength={400} autoComplete="off"/>
                   <button data-testid="button-next-request" type="submit" aria-label="Send" disabled={converse.isPending || voiceState !== 'idle'} className="btn-primary lift !min-h-12 !px-4"><Send size={17}/></button>
                 </form>
               </div>
               <p role="status" data-testid="status-voice" className="mt-3 text-xs leading-relaxed text-muted-foreground">{voiceState === 'starting' ? 'Starting the microphone…' : voiceState === 'recording' ? `Listening… ${seconds}s. Pause when you’re done and it stops by itself.` : voiceState === 'transcribing' ? 'Writing down what you said…' : config.data?.audioEnabled ? 'Tap the microphone to talk, or type. Your recording is turned into text and deleted right away.' : 'Voice input is not enabled for this pilot. Type your answer.'}</p>
             </div>
             {!profile.data?.role && <div className="mt-8"><button data-testid="button-back-role" onClick={() => { cancelVoice(); stopSpeaking(); setError(''); setStep(0); }} className="text-sm font-semibold text-muted-foreground"><ArrowLeft size={16} className="mr-2 inline"/>Back</button></div>}</div>}
          {step === 2 && <form onSubmit={toReview} className="page-enter"><SectionLabel>MAKE IT SPECIFIC</SectionLabel><h2 className="display text-4xl sm:text-5xl">The details matter.</h2><p className="mt-4 text-sm text-muted-foreground">Nothing is bought here. These fields make your request useful for research.</p>{narrative.trim() && <div data-testid="panel-your-words" className="mt-6 rounded-2xl border border-border bg-background p-5"><span className="mono text-[9px] font-bold text-muted-foreground">YOUR WORDS</span><p className="mt-2 text-sm font-semibold leading-relaxed">“{narrative.trim()}”</p><p data-testid="text-suggestion-source" className="mt-3 text-xs leading-relaxed text-muted-foreground">{suggestion ? `${sourceLabel}. Check every field below: you can edit anything, and nothing is recorded until you submit.` : 'We couldn’t suggest details this time, so please fill them in yourself.'}</p><button type="button" data-testid="button-edit-words" onClick={() => { setError(''); setStep(1); }} className="mt-3 mr-5 text-xs font-semibold text-primary underline underline-offset-4">Edit my words</button>{suggestion && <button type="button" data-testid="button-clear-suggestions" onClick={clearSuggestions} className="mt-3 text-xs font-semibold text-destructive underline underline-offset-4">Reject suggestions and start blank</button>}</div>}{stillVague && <div role="status" data-testid="status-clarification" className="mt-4 rounded-2xl border border-[#dbbc7d] bg-[#f7ecd2] p-4 text-sm leading-relaxed text-[#745823]"><strong>One question:</strong> {suggestion!.clarification}</div>}<div className="mt-8 space-y-5"><div><label htmlFor="item" className="label">Item you need <span className="text-destructive">*</span>{tag('item')}</label><input id="item" data-testid="input-item" className="field" value={item} onChange={e => setItem(e.target.value)} maxLength={240} placeholder="Describe the item"/></div><div><label htmlFor="category" className="label">Category <span className="text-destructive">*</span>{tag('category')}</label><input id="category" data-testid="input-category" className="field" value={category} onChange={e => setCategory(e.target.value)} maxLength={80} placeholder="What kind of item is it?"/></div><div><label htmlFor="merchant" className="label">Preferred merchant <span className="font-normal text-muted-foreground">· optional</span>{tag('merchant')}</label><input id="merchant" data-testid="input-merchant" className="field" value={merchant} onChange={e => setMerchant(e.target.value)} maxLength={160} placeholder="Leave blank if you’re flexible"/>{merchant.trim() && !supported && <p data-testid="status-merchant-unsupported-preview" className="mt-2 text-xs text-[#8a662d]">We can’t purchase from this merchant yet. Your request has been recorded only after you submit it.</p>}</div><div><label htmlFor="budget" className="label">Maximum total budget <span className="text-destructive">*</span>{tag('budget')}</label><div className="relative"><span className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground">$</span><input id="budget" data-testid="input-budget" inputMode="decimal" className="field !pl-8" value={budget} onChange={e => setBudget(e.target.value)} placeholder="0.00"/></div><p className="mt-2 text-xs text-muted-foreground">The maximum total you would spend, including taxes and fees. This is not a price quote.{suggestion && suggestion.budgetCents == null && !budget.trim() ? ' We didn’t see a budget in your sentence, so it’s blank.' : ''}</p></div></div><div className="mt-9 flex items-center justify-between gap-3"><button type="button" data-testid="button-back-request" onClick={() => { setError(''); setStep(1); }} className="text-sm font-semibold text-muted-foreground"><ArrowLeft size={16} className="mr-2 inline"/>Back</button><button data-testid="button-review-request" className="btn-primary lift">Review request <ArrowRight size={17}/></button></div></form>}
          {step === 3 && <div className="page-enter"><SectionLabel>CHECK BEFORE YOU SEND</SectionLabel><h2 className="display text-4xl sm:text-5xl">Does this look right?</h2><p className="mt-4 text-sm leading-relaxed text-muted-foreground">You are submitting a research request, not placing an order.</p><div className="mt-8 divide-y divide-border rounded-2xl border border-border bg-background px-5">{[...(narrative.trim() ? [['Your words', `“${narrative.trim()}”`]] : []), ['Item', item], ['Category', category], ['Preferred merchant', merchant || 'No preference'], ['Maximum total including taxes and fees', money(Math.round(Number(budget) * 100))], ['Details filled by', suggestion ? `${sourceLabel}${editedSuggestion ? ', edited by you' : ', confirmed by you'}` : 'You']].map(([label, value]) => <div key={label} className="flex justify-between gap-4 py-4 text-sm"><span className="text-muted-foreground">{label}</span><strong className="max-w-[55%] text-right font-semibold break-words">{value}</strong></div>)}</div><div className="mt-5 flex gap-3 rounded-xl bg-[#f4e8d0] p-4 text-xs leading-relaxed text-[#75582d]"><LockKeyhole size={18} className="shrink-0"/><span>TEST MODE. Submitting records your request for research. No purchase, order, or charge will occur.</span></div><div className="mt-9 flex items-center justify-between gap-3"><button data-testid="button-edit-request" onClick={() => { setError(''); setStep(2); }} className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground"><PenLine size={16}/>Edit details</button><button data-testid="button-submit-request" disabled={createRequest.isPending} onClick={submitRequest} className="btn-primary lift">{createRequest.isPending ? 'Recording…' : 'Submit request'} <ChevronRight size={17}/></button></div></div>}
        </div>}
      </VerifiedEmailGate>
    </div>
  </div>;
}

export default function RequestPage() {
  return <PilotShell compact><div className="mx-auto max-w-[1180px] px-5 pt-11 md:px-10 md:pt-16"><RequestExperience/></div></PilotShell>;
}