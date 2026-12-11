
import React, { useRef, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { StudyRequestData, AppMode, DifficultyLevel, HomeworkFile, UserProfile } from '../types';
import { 
  BookOpen, 
  GraduationCap, 
  School, 
  User, 
  BookType, 
  HelpCircle, 
  BarChart, 
  Sparkles, 
  Zap, 
  Crown, 
  Image as ImageIcon, 
  X, 
  Mic, 
  MicOff, 
  FileText, 
  FileSpreadsheet, 
  FileCode, 
  FileUp,
  AlertCircle
} from 'lucide-react';
import { VoiceDictationSession } from '../services/audioService';
import { SettingsService } from '../services/settingsService';
import { LanguageSelector } from './LanguageSelector';

interface InputFormProps {
  data: StudyRequestData;
  mode: AppMode;
  onChange: (field: keyof StudyRequestData, value: string | number | boolean) => void;
  onFillSample?: () => void;
  disabled?: boolean;
  lockGradeClass?: boolean;
  onFilesUpload?: (files: HomeworkFile[]) => void;
  homeworkFiles?: HomeworkFile[];
  userProfile?: UserProfile;
  onOpenUpgrade?: () => void;
}


const DIFFICULTY_OPTIONS: { value: DifficultyLevel; label: string; subLabel: string }[] = [
  { value: 'Easy', label: 'Easy', subLabel: 'Foundations' },
  { value: 'Medium', label: 'Medium', subLabel: 'Standard' },
  { value: 'Hard', label: 'Hard', subLabel: 'Exam Prep' },
];

const getMimeTypeFromExtension = (filename: string): string => {
  const ext = filename.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'pdf': return 'application/pdf';
    case 'doc': return 'application/msword';
    case 'docx': return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    case 'xls': return 'application/vnd.ms-excel';
    case 'xlsx': return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    case 'csv': return 'text/csv';
    case 'txt': return 'text/plain';
    case 'md': return 'text/plain';
    case 'png': return 'image/png';
    case 'jpg':
    case 'jpeg': return 'image/jpeg';
    case 'webp': return 'image/webp';
    default: return 'application/octet-stream';
  }
};

const getFileMetadata = (file: HomeworkFile) => {
  const type = file.type.toLowerCase();
  const name = file.name || "File";
  
  if (type.startsWith("image/")) {
    return {
      isImage: true,
      bgColor: "bg-slate-100 dark:bg-slate-800",
      textColor: "text-slate-600 dark:text-slate-300",
      borderColor: "border-slate-200 dark:border-slate-700",
      icon: ImageIcon,
      label: "Image"
    };
  }
  if (type === "application/pdf") {
    return {
      isImage: false,
      bgColor: "bg-red-50 dark:bg-red-950/20",
      textColor: "text-red-600 dark:text-red-400",
      borderColor: "border-red-100 dark:border-red-900/30",
      icon: FileText,
      label: "PDF"
    };
  }
  if (type.includes("sheet") || type.includes("excel") || type.includes("csv") || name.endsWith(".xlsx") || name.endsWith(".xls") || name.endsWith(".csv")) {
    return {
      isImage: false,
      bgColor: "bg-emerald-50 dark:bg-emerald-950/20",
      textColor: "text-emerald-600 dark:text-emerald-400",
      borderColor: "border-emerald-100 dark:border-emerald-900/30",
      icon: FileSpreadsheet,
      label: "Sheet"
    };
  }
  if (type.includes("word") || type.includes("officedocument") || name.endsWith(".docx") || name.endsWith(".doc") || name.endsWith(".odt")) {
    return {
      isImage: false,
      bgColor: "bg-blue-50 dark:bg-blue-950/20",
      textColor: "text-blue-600 dark:text-blue-400",
      borderColor: "border-blue-100 dark:border-blue-900/30",
      icon: FileText,
      label: "Document"
    };
  }
  return {
    isImage: false,
    bgColor: "bg-slate-50 dark:bg-slate-900",
    textColor: "text-slate-600 dark:text-slate-400",
    borderColor: "border-slate-100 dark:border-slate-800",
    icon: FileCode,
    label: "Text"
  };
};

const InputForm: React.FC<InputFormProps> = ({ 
  data, 
  mode, 
  onChange, 
  onFillSample, 
  disabled, 
  lockGradeClass,
  onFilesUpload,
  homeworkFiles = [],
  userProfile,
  onOpenUpgrade
}) => {

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [settingsLanguage, setSettingsLanguage] = useState<string>(
    () => SettingsService.getSettings().learning?.language || 'English'
  );
  const isRewardMode = mode === AppMode.QUIZ && data.questionCount === 10 && data.difficulty === 'Hard';
  const isPremium = Boolean(userProfile?.planType && userProfile.planType !== 'Free');
  const lockBoard = !isPremium;
  const isGradeLocked = lockGradeClass ?? !isPremium;

  useEffect(() => {
    const handleSettingsSync = () => {
      const lang = SettingsService.getSettings().learning?.language || 'English';
      setSettingsLanguage(lang);
    };
    window.addEventListener('settings-changed', handleSettingsSync);
    return () => window.removeEventListener('settings-changed', handleSettingsSync);
  }, []);

  const stateRef = useRef({
    mode,
    homeworkQuery: data.homeworkQuery,
    chapterName: data.chapterName,
    onChange
  });

  // Keep stateRef up to date
  useEffect(() => {
    stateRef.current = {
      mode,
      homeworkQuery: data.homeworkQuery,
      chapterName: data.chapterName,
      onChange
    };
  });

  const voiceSessionRef = useRef<VoiceDictationSession | null>(null);

  useEffect(() => {
    return () => {
      if (voiceSessionRef.current) {
        voiceSessionRef.current.stop().catch(() => {});
        voiceSessionRef.current = null;
      }
    };
  }, []);

  const toggleVoiceInput = async () => {
    setVoiceNotice(null);

    if (isListening) {
      setIsListening(false);
      if (voiceSessionRef.current) {
        try {
          const transcript = await voiceSessionRef.current.stop();
          if (transcript) {
            const { mode, homeworkQuery, chapterName, onChange } = stateRef.current;
            if (mode === AppMode.HOMEWORK) {
              const currentVal = homeworkQuery || '';
              if (!currentVal.toLowerCase().includes(transcript.toLowerCase())) {
                onChange('homeworkQuery', currentVal + (currentVal ? ' ' : '') + transcript);
              }
            } else {
              const currentVal = chapterName || '';
              if (!currentVal.toLowerCase().includes(transcript.toLowerCase())) {
                onChange('chapterName', currentVal + (currentVal ? ' ' : '') + transcript);
              }
            }
          }
        } catch (e) {
          console.warn('InputForm voice stop notice:', e);
        }
        voiceSessionRef.current = null;
      }
    } else {
      try {
        const session = new VoiceDictationSession({
          language: data.language || 'English',
          onInterim: (text) => {
            const { mode, homeworkQuery, chapterName, onChange } = stateRef.current;
            if (mode === AppMode.HOMEWORK) {
              const currentVal = homeworkQuery || '';
              onChange('homeworkQuery', currentVal + (currentVal ? ' ' : '') + text);
            } else {
              const currentVal = chapterName || '';
              onChange('chapterName', currentVal + (currentVal ? ' ' : '') + text);
            }
          },
          onFinal: (text) => {
            const { mode, homeworkQuery, chapterName, onChange } = stateRef.current;
            if (mode === AppMode.HOMEWORK) {
              const currentVal = homeworkQuery || '';
              onChange('homeworkQuery', currentVal + (currentVal ? ' ' : '') + text);
            } else {
              const currentVal = chapterName || '';
              onChange('chapterName', currentVal + (currentVal ? ' ' : '') + text);
            }
          },
          onError: (err) => {
            setVoiceNotice(err);
            setIsListening(false);
          },
          onRecordingStateChange: (rec) => {
            setIsListening(rec);
          }
        });

        voiceSessionRef.current = session;
        await session.start();
        setIsListening(true);
      } catch (err: any) {
        console.error('Failed to start InputForm dictation:', err);
        setVoiceNotice(err.message || 'Microphone access is unavailable. Please grant microphone permissions.');
        setIsListening(false);
      }
    }
  };


  const getEstimatedCost = () => {
    if (mode === AppMode.SUMMARY) return 10;
    if (mode === AppMode.HOMEWORK) {
      return 10;
    }
    if (mode === AppMode.QUIZ) {
      if (isRewardMode) return 0;
      let cost = 10;
      const qCount = data.questionCount || 5;
      cost += Math.ceil(qCount / 2);
      if (data.difficulty === 'Hard') cost += 5;
      return cost;
    }
    return 0;
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && onFilesUpload) {
      const readers = Array.from(files).map(file => {
        return new Promise<HomeworkFile>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => {
            resolve({
              name: file.name,
              type: file.type || getMimeTypeFromExtension(file.name),
              dataUrl: reader.result as string
            });
          };
          reader.readAsDataURL(file);
        });
      });
      
      Promise.all(readers).then(results => {
        onFilesUpload([...homeworkFiles, ...results]);
      });
    }
  };

  const removeFile = (index: number) => {
    if (onFilesUpload) {
      const newFiles = [...homeworkFiles];
      newFiles.splice(index, 1);
      onFilesUpload(newFiles);
    }
  };

  const cost = getEstimatedCost();

  const renderInput = (
    label: string, 
    field: keyof StudyRequestData, 
    Icon: React.ElementType, 
    placeholder: string,
    staggerIdx = 0
  ) => (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: staggerIdx * 0.055, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-1"
    >
      <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{label}</label>
      <div className="relative group">
        <Icon className="absolute left-3 top-2.5 w-4 h-4 text-slate-400 dark:text-slate-400 group-focus-within:text-primary-600 dark:group-focus-within:text-primary-400 group-focus-within:scale-110 group-hover:scale-110 group-hover:rotate-6 transition-all duration-300" />
        <input
          type="text"
          value={data[field] as string}
          onChange={(e) => onChange(field, e.target.value)}
          disabled={disabled}
          placeholder={placeholder}
          className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 focus:bg-white dark:focus:bg-slate-800 outline-none transition-all duration-200 disabled:opacity-60 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-400 text-sm"
        />
      </div>
    </motion.div>
  );

  const renderDifficultySelector = (staggerIdx: number) => {
    const activeDifficulty = (data.difficulty || 'Medium') as DifficultyLevel;
    return (
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: staggerIdx * 0.055, ease: [0.16, 1, 0.3, 1] }}
        className="space-y-1"
      >
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1">
            <BarChart className="w-3 h-3 text-slate-400" />
            Difficulty
          </label>
          {mode === AppMode.QUIZ && activeDifficulty === 'Hard' && (
            <span className="text-[9px] font-bold text-amber-600 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 rounded-full">
              {isRewardMode ? 'Reward Active' : '+5 Credits'}
            </span>
          )}
        </div>
        <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100/90 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700 rounded-xl relative isolate">
          {DIFFICULTY_OPTIONS.map((opt) => {
            const isSelected = activeDifficulty === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                disabled={disabled}
                onClick={() => onChange('difficulty', opt.value)}
                className={`relative z-10 py-1.5 px-2 rounded-lg text-xs font-bold transition-colors flex flex-col items-center justify-center cursor-pointer disabled:opacity-50 ${
                  isSelected
                    ? 'text-primary-700 dark:text-primary-300'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {isSelected && (
                  <motion.div
                    layoutId={`difficulty-pill-${mode}`}
                    transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                    className="absolute inset-0 bg-white dark:bg-slate-900 rounded-lg shadow-xs border border-primary-200/80 dark:border-primary-700/70 -z-10"
                  />
                )}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </motion.div>
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-slate-200 dark:border-slate-800 p-5 mb-5 relative"
    >
      {/* Background decoration (clipped internally so dropdowns are never clipped) */}
      <div className="absolute inset-0 overflow-hidden rounded-xl pointer-events-none">
        <div className="absolute top-0 right-0 w-32 h-32 bg-primary-50 dark:bg-primary-900/20 rounded-full blur-3xl -mr-16 -mt-16"></div>
      </div>

      <div className="flex flex-wrap justify-between items-center gap-3 mb-4 relative z-10 perspective-1200">
        <motion.h2
          key={`heading-${mode}`}
          initial={{ opacity: 0, scale: 0.88, rotateX: 16, y: 6 }}
          animate={{ opacity: 1, scale: 1, rotateX: 0, y: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="text-base font-bold text-slate-800 dark:text-white flex items-center gap-2 preserve-3d"
        >
          <BookOpen className="w-4 h-4 text-primary-600 dark:text-primary-400" />
          {mode === AppMode.HOMEWORK
            ? 'Homework Checker'
            : mode === AppMode.QUIZ
            ? 'Quiz Creator — Study Details'
            : 'Summary Creator — Study Details'}
        </motion.h2>

        <div className="flex flex-wrap items-center gap-2">
          <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-bold uppercase tracking-wide ${isRewardMode ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-100 dark:border-emerald-800/60' : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-100 dark:border-amber-800/60'}`}>
            {isRewardMode ? (
              <>
                <Crown className="w-3 h-3 fill-emerald-500 text-emerald-500" />
                Reward: +50 Credits (Free Gen)
              </>
            ) : (
              <>
                <Zap className="w-3 h-3 fill-amber-500 text-amber-500" />
                Cost: {cost} Credits
              </>
            )}
          </div>
          
          {onFillSample && (
            <motion.button
              whileHover={{ scale: 1.05, y: -1 }}
              whileTap={{ scale: 0.95 }}
              onClick={onFillSample}
              disabled={disabled}
              className="flex items-center gap-1.5 px-3 py-1 text-[10px] font-bold text-primary-700 dark:text-primary-300 bg-primary-50 dark:bg-primary-950/40 hover:bg-primary-100 dark:hover:bg-primary-900/50 border border-primary-100 dark:border-primary-800/60 rounded-full transition-colors disabled:opacity-50 uppercase tracking-wide cursor-pointer group"
              title="Fill with sample data"
            >
              <Sparkles className="w-3 h-3 fill-primary-400 text-primary-600 dark:text-primary-400 group-hover:rotate-12 transition-transform duration-300" />
              Try Example
            </motion.button>
          )}
        </div>
      </div>

      {mode === AppMode.HOMEWORK && (
        <div className="mb-6 space-y-4">
          <div className="p-3 bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/50 rounded-xl text-xs text-indigo-900 dark:text-indigo-200 leading-relaxed">
            <span className="font-bold">Homework Checker Mode:</span> SJ Tutor AI checks whether your attempted answer is <span className="font-semibold">Correct or Wrong</span> and explains the exact right answer — it does not write homework from scratch. Enter both the question and your answer (or upload a photo of your completed work).
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            <AnimatePresence initial={false}>
              {homeworkFiles.map((file, idx) => {
                const meta = getFileMetadata(file);
                return (
                  <motion.div
                    key={`${file.name}-${idx}`}
                    initial={{ opacity: 0, x: -16, scale: 0.9 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.85 }}
                    transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                    className="relative aspect-square rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-sm group scan-line-overlay"
                  >
                    {meta.isImage ? (
                      <img src={file.dataUrl} alt={file.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className={`w-full h-full ${meta.bgColor} flex flex-col items-center justify-center p-3 select-none text-center`}>
                        <meta.icon className={`w-10 h-10 ${meta.textColor} mb-2`} />
                        <span className={`text-[10px] font-bold ${meta.textColor} uppercase tracking-wider block mb-1`}>{meta.label}</span>
                        <p className="text-[10px] text-slate-500 font-medium truncate w-full px-1">{file.name}</p>
                      </div>
                    )}
                    <button 
                      onClick={() => removeFile(idx)}
                      className="absolute top-1.5 right-1.5 p-1 bg-red-500 hover:bg-red-600 text-white rounded-full shadow-lg transition-all opacity-0 group-hover:opacity-100 z-10 cursor-pointer"
                      title="Remove file"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </motion.div>
                );
              })}
            </AnimatePresence>
            <motion.button
              type="button"
              whileHover={{ scale: 1.02, y: -2 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => fileInputRef.current?.click()}
              className="aspect-square border-2 border-dashed border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:bg-primary-50 dark:hover:bg-primary-950/30 hover:border-primary-300 dark:hover:border-primary-700 rounded-xl flex flex-col items-center justify-center transition-colors group p-3 cursor-pointer"
            >
              <div className="w-10 h-10 bg-white dark:bg-slate-800 rounded-full flex items-center justify-center shadow-sm mb-2 group-hover:scale-110 transition-transform">
                <FileUp className="w-5 h-5 text-slate-400 group-hover:text-primary-500" />
              </div>
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider text-center">Upload Work</span>
              <span className="text-[8px] text-slate-400 text-center mt-0.5 leading-tight">PHOTO OF YOUR ANSWERS, PDF, DOCS</span>
            </motion.button>
          </div>

          {voiceNotice && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-xl flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300 animate-error-shake">
              <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="flex-1">
                <span className="font-semibold">Microphone Notice:</span> {voiceNotice}
              </div>
              <button 
                type="button" 
                onClick={() => setVoiceNotice(null)}
                className="text-amber-500 hover:text-amber-800 dark:hover:text-white p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.08 }}
            className="space-y-1"
          >
            <div className="flex justify-between items-center">
              <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Question & Your Attempted Answer</label>
              <button
                type="button"
                onClick={toggleVoiceInput}
                disabled={disabled}
                className={`flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] uppercase font-bold transition-colors ${
                  isListening
                    ? 'bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 animate-pulse'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
                title="Dictate your request"
              >
                {isListening ? (
                  <><MicOff className="w-3 h-3" /> Listening...</>
                ) : (
                  <><Mic className="w-3 h-3" /> Dictate</>
                )}
              </button>
            </div>
            <textarea
              value={data.homeworkQuery || ''}
              onChange={(e) => onChange('homeworkQuery', e.target.value)}
              placeholder={"Q: Who is the Prime Minister of India?\nA: Draupadi Murmu\n\nEnter both the question and your attempted answer (or upload a photo of your written work) so SJ Tutor AI can check if it is correct or wrong."}
              className="w-full p-4 bg-slate-50 dark:bg-slate-800/90 focus:bg-white dark:focus:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none transition-all duration-300 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-400 text-sm min-h-[112px] focus:min-h-[156px] resize-none"
            />
          </motion.div>

          <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileChange} 
            accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.md,image/*" 
            multiple
            className="hidden" 
          />
        </div>
      )}
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-4 mb-4 relative z-10">
        {mode === AppMode.HOMEWORK ? (
          <>
            {renderInput("Subject", "subject", BookType, "e.g. Mathematics", 1)}
            {renderInput("Topic/Chapter", "chapterName", BookOpen, "e.g. Calculus / Integration", 2)}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 3 * 0.055, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-1"
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Class / Grade</label>
                {isGradeLocked ? (
                  <button
                    type="button"
                    onClick={() => onOpenUpgrade?.()}
                    className="text-[9px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-800/60 px-2 py-0.5 rounded-full flex items-center gap-1 transition-all hover:scale-105 active:scale-95"
                    title="Upgrade to change Class or Grade"
                  >
                    <Crown className="w-2.5 h-2.5 fill-amber-500 text-amber-500" />
                    Upgrade to Change
                  </button>
                ) : (
                  isPremium && (
                    <span className="text-[9px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <Crown className="w-2.5 h-2.5 fill-emerald-500" /> Premium Unlocked
                    </span>
                  )
                )}
              </div>
              <div 
                className={`relative group ${isGradeLocked ? 'cursor-pointer' : ''}`}
                onClick={() => {
                  if (isGradeLocked && onOpenUpgrade) {
                    onOpenUpgrade();
                  }
                }}
              >
                <GraduationCap className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={data.gradeClass}
                  onChange={(e) => {
                    if (!isGradeLocked) {
                      onChange("gradeClass", e.target.value);
                    }
                  }}
                  readOnly={isGradeLocked}
                  disabled={disabled}
                  placeholder="e.g. 10th Grade"
                  title={data.gradeClass || ''}
                  className={`w-full pl-9 ${isGradeLocked ? 'pr-8' : 'pr-3'} py-2 bg-slate-50 dark:bg-slate-800/90 border rounded-lg focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 focus:bg-white dark:focus:bg-slate-800 outline-none transition-all disabled:opacity-60 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-400 text-sm ${
                    isGradeLocked 
                      ? 'border-amber-200/80 dark:border-amber-800/60 bg-amber-50/20 dark:bg-amber-950/20 cursor-pointer select-none' 
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                />
                {isGradeLocked && (
                  <div className="absolute right-2.5 top-2.5 text-amber-500 hover:text-amber-600" title="Locked: Premium required to change">
                    <Crown className="w-4 h-4 fill-amber-500" />
                  </div>
                )}
              </div>
              {isGradeLocked && (
                <p className="text-[9px] text-slate-400 flex items-center gap-1 pt-0.5">
                  <Crown className="w-2.5 h-2.5 text-amber-500" />
                  Locked to profile grade. Upgrade to Premium to customize.
                </p>
              )}
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 4 * 0.055, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-1 relative z-20"
            >
              <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Language</label>
              <LanguageSelector
                value={data.language || settingsLanguage}
                onChange={(val) => onChange('language', val)}
                disabled={disabled}
                settingsDefaultLanguage={settingsLanguage}
              />
            </motion.div>
          </>
        ) : (
          <>
            {renderInput("Subject", "subject", BookType, "e.g. History", 1)}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 2 * 0.055, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-1"
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Class / Grade</label>
                {isGradeLocked ? (
                  <button
                    type="button"
                    onClick={() => onOpenUpgrade?.()}
                    className="text-[9px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-800/60 px-2 py-0.5 rounded-full flex items-center gap-1 transition-all hover:scale-105 active:scale-95"
                    title="Upgrade to change Class or Grade"
                  >
                    <Crown className="w-2.5 h-2.5 fill-amber-500 text-amber-500" />
                    Upgrade to Change
                  </button>
                ) : (
                  isPremium && (
                    <span className="text-[9px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <Crown className="w-2.5 h-2.5 fill-emerald-500" /> Premium Unlocked
                    </span>
                  )
                )}
              </div>
              <div 
                className={`relative group ${isGradeLocked ? 'cursor-pointer' : ''}`}
                onClick={() => {
                  if (isGradeLocked && onOpenUpgrade) {
                    onOpenUpgrade();
                  }
                }}
              >
                <GraduationCap className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={data.gradeClass}
                  onChange={(e) => {
                    if (!isGradeLocked) {
                      onChange("gradeClass", e.target.value);
                    }
                  }}
                  readOnly={isGradeLocked}
                  disabled={disabled}
                  placeholder="e.g. 10th Grade"
                  title={data.gradeClass || ''}
                  className={`w-full pl-9 ${isGradeLocked ? 'pr-8' : 'pr-3'} py-2 bg-slate-50 dark:bg-slate-800/90 border rounded-lg focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 focus:bg-white dark:focus:bg-slate-800 outline-none transition-all disabled:opacity-60 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-400 text-sm ${
                    isGradeLocked 
                      ? 'border-amber-200/80 dark:border-amber-800/60 bg-amber-50/20 dark:bg-amber-950/20 cursor-pointer select-none' 
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                />
                {isGradeLocked && (
                  <div className="absolute right-2.5 top-2.5 text-amber-500 hover:text-amber-600" title="Locked: Premium required to change">
                    <Crown className="w-4 h-4 fill-amber-500" />
                  </div>
                )}
              </div>
              {isGradeLocked && (
                <p className="text-[9px] text-slate-400 flex items-center gap-1 pt-0.5">
                  <Crown className="w-2.5 h-2.5 text-amber-500" />
                  Locked to profile grade. Upgrade to Premium to customize.
                </p>
              )}
            </motion.div>

            {/* Board Field - Restricted to Premium */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 3 * 0.055, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-1"
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Board</label>
                {lockBoard ? (
                  <button
                    type="button"
                    onClick={() => onOpenUpgrade?.()}
                    className="text-[9px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-800/60 px-2 py-0.5 rounded-full flex items-center gap-1 transition-all hover:scale-105 active:scale-95"
                    title="Upgrade to change Educational Board"
                  >
                    <Crown className="w-2.5 h-2.5 fill-amber-500 text-amber-500" />
                    Upgrade to Change
                  </button>
                ) : (
                  <span className="text-[9px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <Crown className="w-2.5 h-2.5 fill-emerald-500" /> Premium Unlocked
                  </span>
                )}
              </div>
              <div 
                className={`relative group ${lockBoard ? 'cursor-pointer' : ''}`}
                onClick={() => {
                  if (lockBoard && onOpenUpgrade) {
                    onOpenUpgrade();
                  }
                }}
              >
                <School className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={data.board || (userProfile?.board || 'CBSE')}
                  onChange={(e) => {
                    if (!lockBoard) {
                      onChange("board", e.target.value);
                    }
                  }}
                  readOnly={lockBoard}
                  disabled={disabled}
                  placeholder="e.g. CBSE / ICSE"
                  title={data.board || (userProfile?.board || 'CBSE')}
                  className={`w-full pl-9 ${lockBoard ? 'pr-8' : 'pr-3'} py-2 bg-slate-50 dark:bg-slate-800/90 border rounded-lg focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 focus:bg-white dark:focus:bg-slate-800 outline-none transition-all disabled:opacity-60 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-400 text-sm ${
                    lockBoard 
                      ? 'border-amber-200/80 dark:border-amber-800/60 bg-amber-50/20 dark:bg-amber-950/20 cursor-pointer select-none' 
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                />
                {lockBoard && (
                  <div className="absolute right-2.5 top-2.5 text-amber-500 hover:text-amber-600" title="Locked: Premium required to change">
                    <Crown className="w-4 h-4 fill-amber-500" />
                  </div>
                )}
              </div>
              {lockBoard && (
                <p className="text-[9px] text-slate-400 flex items-center gap-1 pt-0.5">
                  <Crown className="w-2.5 h-2.5 text-amber-500" />
                  Locked to profile board. Upgrade to Premium to customize.
                </p>
              )}
            </motion.div>

            {/* Language Selector — All World Languages with Search */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 4 * 0.055, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-1 relative z-20"
            >
              <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Language</label>
              <LanguageSelector
                value={data.language || settingsLanguage}
                onChange={(val) => onChange('language', val)}
                disabled={disabled}
                settingsDefaultLanguage={settingsLanguage}
              />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 5 * 0.055, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-1"
            >
              <div className="flex flex-wrap justify-between items-center gap-1.5">
                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Chapter Name</label>
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  disabled={disabled}
                  className={`flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] uppercase font-bold transition-colors ${
                    isListening
                      ? 'bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 animate-pulse'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                  title="Dictate Chapter"
                >
                  {isListening ? (
                    <><MicOff className="w-3 h-3" /> Listening...</>
                  ) : (
                    <><Mic className="w-3 h-3" /> Dictate</>
                  )}
                </button>
              </div>
              <div className="relative group">
                <BookOpen className="absolute left-3 top-2.5 w-4 h-4 text-slate-400 group-focus-within:text-primary-600 dark:group-focus-within:text-primary-400 transition-colors" />
                <input
                  type="text"
                  value={data.chapterName as string}
                  onChange={(e) => onChange('chapterName', e.target.value)}
                  disabled={disabled}
                  placeholder="e.g. The French Revolution"
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800/90 focus:bg-white dark:focus:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none transition-all duration-200 disabled:opacity-60 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-400 text-sm"
                />
              </div>
            </motion.div>
            {renderInput("Author (Optional)", "author", User, "e.g. NCERT", 6)}
          </>
        )}

        {/* Summary / AI Notes Specific Options */}
        {mode === AppMode.SUMMARY && (
          <>
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 7 * 0.055, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-1"
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">No. of Characters</label>
                {!isPremium ? (
                  <button
                    type="button"
                    onClick={() => onOpenUpgrade?.()}
                    className="text-[9px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-800/60 px-2 py-0.5 rounded-full flex items-center gap-1 transition-all hover:scale-105 active:scale-95"
                    title="Free accounts: Up to 10,000 characters. Upgrade for 10,000+"
                  >
                    <Crown className="w-2.5 h-2.5 fill-amber-500 text-amber-500 shrink-0" />
                    Max 10,000 (Free) • 10,000+ Premium
                  </button>
                ) : (
                  <span className="text-[9px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <Crown className="w-2.5 h-2.5 fill-emerald-500 shrink-0" /> Up to 20,000 Chars
                  </span>
                )}
              </div>
              <div className="relative group">
                <FileText className="absolute left-3 top-2.5 w-4 h-4 text-slate-400 group-focus-within:text-primary-600 dark:group-focus-within:text-primary-400 transition-colors" />
                <input
                  type="number"
                  value={data.maxCharacters || 5000}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    if (!isNaN(val)) {
                      if (val < 0) {
                        onChange('maxCharacters', 500);
                      } else if (!isPremium && val > 10000) {
                        onChange('maxCharacters', 10000);
                        onOpenUpgrade?.();
                      } else if (val > 20000) {
                        onChange('maxCharacters', 20000);
                      } else {
                        onChange('maxCharacters', val);
                      }
                    } else {
                      onChange('maxCharacters', 0);
                    }
                  }}
                  disabled={disabled}
                  min="500"
                  max={isPremium ? 20000 : 10000}
                  step="500"
                  placeholder="e.g. 5000"
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800/90 focus:bg-white dark:focus:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none transition-all disabled:opacity-60 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-400 text-sm"
                />
              </div>
              {!isPremium && (
                <p className="text-[9px] text-slate-400 flex items-start gap-1 pt-0.5 leading-relaxed">
                  <Crown className="w-2.5 h-2.5 text-amber-500 shrink-0 mt-0.5" />
                  <span>Free accounts support up to 10,000 characters. Upgrade to Premium for 10,000+ extensive notes!</span>
                </p>
              )}
            </motion.div>

            {renderDifficultySelector(8)}

            <div className="col-span-full mt-1">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1.5 leading-relaxed">
                <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                <span>
                  Tip: Customize <span className="font-bold text-primary-600 dark:text-primary-400">No. of Characters</span> (e.g. 5,000) and{' '}
                  <span className="font-bold text-primary-600 dark:text-primary-400">Difficulty</span> for syllabus-aligned study notes!
                </span>
              </p>
            </div>
          </>
        )}

        {/* Quiz Specific Options */}
        {mode === AppMode.QUIZ && (
          <>
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 7 * 0.055, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-1"
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">No. of Questions</label>
                {!isPremium ? (
                  <button
                    type="button"
                    onClick={() => onOpenUpgrade?.()}
                    className="text-[9px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-800/60 px-2 py-0.5 rounded-full flex items-center gap-1 transition-all hover:scale-105 active:scale-95"
                    title="Free accounts: Up to 15 questions. Upgrade for 15+"
                  >
                    <Crown className="w-2.5 h-2.5 fill-amber-500 text-amber-500 shrink-0" />
                    Max 15 (Free) • 15+ Premium
                  </button>
                ) : (
                  <span className="text-[9px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <Crown className="w-2.5 h-2.5 fill-emerald-500 shrink-0" /> Up to 50 Questions
                  </span>
                )}
              </div>
              <div className="relative group">
                <HelpCircle className="absolute left-3 top-2.5 w-4 h-4 text-slate-400 group-focus-within:text-primary-600 dark:group-focus-within:text-primary-400 transition-colors" />
                <input
                  type="number"
                  value={data.questionCount || ''}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    if (!isNaN(val)) {
                      if (val < 0) {
                        onChange('questionCount', 1);
                      } else if (!isPremium && val > 15) {
                        onChange('questionCount', 15);
                        onOpenUpgrade?.();
                      } else if (val > 50) {
                        onChange('questionCount', 50);
                      } else {
                        onChange('questionCount', val);
                      }
                    } else {
                      onChange('questionCount', 0);
                    }
                  }}
                  onBlur={() => {
                    if (!data.questionCount || data.questionCount < 1) {
                      onChange('questionCount', 5);
                    }
                  }}
                  disabled={disabled}
                  min="1"
                  max={isPremium ? 50 : 15}
                  placeholder="e.g. 10"
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800/90 focus:bg-white dark:focus:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 outline-none transition-all disabled:opacity-60 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-400 text-sm"
                />
              </div>
              {!isPremium && (
                <p className="text-[9px] text-slate-400 flex items-start gap-1 pt-0.5 leading-relaxed">
                  <Crown className="w-2.5 h-2.5 text-amber-500 shrink-0 mt-0.5" />
                  <span>Free accounts can generate up to 15 questions. Upgrade to Premium for 15+ questions (up to 50)!</span>
                </p>
              )}
            </motion.div>

            {renderDifficultySelector(8)}
            
            {/* Helper text for Quiz XP, Coins & Bonus Challenge */}
            <div className="col-span-full mt-1 space-y-1">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1.5 leading-relaxed">
                <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                <span>
                  Complete all questions in any quiz to earn{' '}
                  <span className="font-bold text-indigo-600 dark:text-indigo-400">XP &amp; Coins</span>!
                  {data.questionCount !== 10 || data.difficulty !== 'Hard' ? (
                    <>
                      {' '}Select <span className="font-bold text-primary-600 dark:text-primary-400">10 Questions</span> with{' '}
                      <span className="font-bold text-primary-600 dark:text-primary-400">Hard</span> difficulty and score{' '}
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">75%+</span> to also earn{' '}
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">50 Credits</span>.
                    </>
                  ) : null}
                </span>
              </p>
            </div>
          </>
        )}
      </div>
    </motion.div>
  );
};

export default InputForm;
