import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, SkipForward, SkipBack, Heart, Share2, Repeat, Shuffle, MoreHorizontal, Upload, Download, Video } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import html2canvas from 'html2canvas';
import { toCanvas } from 'html-to-image';
import bgImage from './assets/images/couple_silhouette_bg_1779115114193.png';
import customLogo from './assets/images/IMG_1456.png';

const TransparentLogo = ({ src, className }: { src: string, className?: string }) => {
  const [dataUrl, setDataUrl] = useState<string>(src);

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = "Anonymous";
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;
      
      // Use top-left pixel as the background color key
      const bgR = data[0];
      const bgG = data[1];
      const bgB = data[2];
      
      // Increased tolerance for compression artifacts
      const tolerance = 60;
      
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i+1];
        const b = data[i+2];
        
        const dist = Math.sqrt(Math.pow(r - bgR, 2) + Math.pow(g - bgG, 2) + Math.pow(b - bgB, 2));
        
        if (dist < tolerance) {
          // Smooth alpha transition for edges (anti-aliasing)
          const alpha = Math.min(255, Math.max(0, (dist / tolerance) * 255));
          data[i+3] = alpha;
        }
      }
      
      ctx.putImageData(imageData, 0, 0);
      setDataUrl(canvas.toDataURL());
    };
    img.src = src;
  }, [src]);

  return <img src={dataUrl} className={className} alt="Logo" />;
};

interface LyricLine {
  time: number;
  text: string;
}

export default function App() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isLiked, setIsLiked] = useState(false);
  
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState(225); // Default to 3:45 
  const [currentTime, setCurrentTime] = useState(0);
  const [songTitle, setSongTitle] = useState("Our Forever Melody");
  const [backgrounds, setBackgrounds] = useState<string[]>([bgImage]);
  const [slideshowInterval] = useState(6); // Change every 6 seconds
  
  // Calculate current background based on time to create a slideshow effect
  const currentBg = backgrounds.length > 0 
      ? backgrounds[Math.floor(currentTime / slideshowInterval) % backgrounds.length] 
      : bgImage;
  
  const [lyrics, setLyrics] = useState<LyricLine[]>([]);
  const [activeLyricIndex, setActiveLyricIndex] = useState(-1);
  
  const [rawLyricsText, setRawLyricsText] = useState("");
  const [isSyncMode, setIsSyncMode] = useState(false);
  const [syncPendingLines, setSyncPendingLines] = useState<string[]>([]);
  const [syncCurrentIndex, setSyncCurrentIndex] = useState(0);
  
  const [isRecordingPromptOpen, setIsRecordingPromptOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);

  const audioRef = useRef<HTMLAudioElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);
  const lyricsInputRef = useRef<HTMLInputElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);

  // Auto progress for mock or actual audio
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isPlaying && !audioUrl) {
      interval = setInterval(() => {
        setCurrentTime(p => {
          const next = p + 0.5;
          if (next >= duration) {
            setIsPlaying(false);
            return 0;
          }
          return next;
        });
      }, 500);
    }
    return () => clearInterval(interval);
  }, [isPlaying, audioUrl, duration]);

  useEffect(() => {
    if (!audioUrl) {
      setProgress((currentTime / duration) * 100);
    }
  }, [currentTime, duration, audioUrl]);

  // Track active lyric
  useEffect(() => {
    if (lyrics.length > 0) {
      let index = -1;
      for (let i = 0; i < lyrics.length; i++) {
        if (currentTime >= lyrics[i].time) {
          index = i;
        } else {
          break;
        }
      }
      setActiveLyricIndex(index);
    }
  }, [currentTime, lyrics]);

  useEffect(() => {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.play().catch(e => console.error("Play error:", e));
      } else {
        audioRef.current.pause();
      }
    }
  }, [isPlaying, audioUrl]);

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      const current = audioRef.current.currentTime;
      const d = audioRef.current.duration;
      setCurrentTime(Number.isFinite(current) ? current : 0);
      if (Number.isFinite(d) && d > 0) {
        setProgress((current / d) * 100);
      } else {
        setProgress(0);
      }
    }
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      const d = audioRef.current.duration;
      if (Number.isFinite(d)) {
        setDuration(d);
      }
    }
  };

  const handleError = () => {
    setIsPlaying(false);
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const bounds = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - bounds.left;
    const percent = Math.max(0, Math.min(1, x / bounds.width));
    
    if (audioRef.current && audioUrl) {
      const d = audioRef.current.duration;
      if (Number.isFinite(d)) {
        audioRef.current.currentTime = percent * d;
      }
    } else {
      setCurrentTime(percent * duration);
    }
  };

  const skipTime = (amount: number) => {
    if (audioRef.current && audioUrl) {
      const d = audioRef.current.duration;
      if (Number.isFinite(d)) {
        audioRef.current.currentTime = Math.max(0, Math.min(d, audioRef.current.currentTime + amount));
      }
    } else {
      setCurrentTime(p => Math.max(0, Math.min(duration, p + amount)));
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setAudioUrl(url);
      setIsPlaying(false);
      setCurrentTime(0);
      setProgress(0);
    }
  };

  const handleBgUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const newUrls = Array.from(files).map((file: File) => URL.createObjectURL(file));
      // Shuffle the new URLs if there are many
      if (newUrls.length > 1) {
         for (let i = newUrls.length - 1; i > 0; i--) {
             const j = Math.floor(Math.random() * (i + 1));
             [newUrls[i], newUrls[j]] = [newUrls[j], newUrls[i]];
         }
      }
      // If adding just one image and we only have the default, replace it. 
      // Otherwise append for slideshow.
      setBackgrounds(prev => {
         if (prev.length === 1 && prev[0] === bgImage) return newUrls;
         return [...prev, ...newUrls];
      });
    }
  };

  const parseAndSetLyrics = (lrcString: string) => {
    const lines = lrcString.split('\n');
    const parsedLyrics: LyricLine[] = [];
    const timeRegex = /\[(\d{2}):(\d{2}\.\d{2}|\d{2})\]/;

    lines.forEach(line => {
      const match = timeRegex.exec(line);
      if (match) {
        const minutes = parseInt(match[1], 10);
        const seconds = parseFloat(match[2]);
        const time = minutes * 60 + seconds;
        const text = line.replace(timeRegex, '').trim();
        if (text) {
           parsedLyrics.push({ time, text });
        }
      }
    });

    setLyrics(parsedLyrics.sort((a, b) => a.time - b.time));
  };

  const handleLyricsUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (evt) => {
        const content = evt.target?.result as string;
        parseAndSetLyrics(content);
      };
      reader.readAsText(file);
    }
  };

  const startSyncMode = () => {
    const lines = rawLyricsText.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    if (lines.length === 0) return;
    setSyncPendingLines(lines);
    setSyncCurrentIndex(0);
    setLyrics([]);
    setIsSyncMode(true);
    
    if (audioRef.current && audioUrl) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(e => console.error("Play error:", e));
        setIsPlaying(true);
    } else {
        setCurrentTime(0);
        setIsPlaying(true);
    }
  };

  const handleSyncNextLine = () => {
    let currentT = currentTime;
    if (audioRef.current && audioUrl) currentT = audioRef.current.currentTime;
    
    if (syncCurrentIndex < syncPendingLines.length) {
        const newLines = [...lyrics, { time: currentT, text: syncPendingLines[syncCurrentIndex] }];
        setLyrics(newLines);
        
        if (syncCurrentIndex + 1 >= syncPendingLines.length) {
             setIsSyncMode(false);
             setIsPlaying(false);
             if (audioRef.current && audioUrl) audioRef.current.pause();
        } else {
             setSyncCurrentIndex(syncCurrentIndex + 1);
        }
    }
  };

  const cancelSyncMode = () => {
    setIsSyncMode(false);
    setIsPlaying(false);
    if (audioRef.current && audioUrl) audioRef.current.pause();
  };

  const handleUndoSyncLine = () => {
    if (syncCurrentIndex > 0) {
      setSyncCurrentIndex(prev => prev - 1);
      setLyrics(prev => prev.slice(0, -1));
      if (audioRef.current && audioUrl) {
        audioRef.current.currentTime = Math.max(0, audioRef.current.currentTime - 3);
      } else {
        setCurrentTime(prev => Math.max(0, prev - 3));
      }
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isSyncMode && e.code === 'Space') {
        e.preventDefault();
        handleSyncNextLine();
      }
    };
    if (isSyncMode) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSyncMode, syncCurrentIndex, syncPendingLines, lyrics, currentTime, audioUrl]);

  const startDirectVideoExport = async () => {
    if (!playerRef.current) return;
    
    setIsExporting(true);
    setExportProgress(0);

    try {
      const canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 1280;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error("Canvas 2D context not supported");

      ctx.fillStyle = '#110F0E';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const stream = canvas.captureStream(60); // 60 FPS target for smoother motion

      let audioStream: MediaStream | null = null;
      if (audioRef.current) {
         try {
             if ((audioRef.current as any).captureStream) {
                 audioStream = (audioRef.current as any).captureStream();
             } else if ((audioRef.current as any).mozCaptureStream) {
                 audioStream = (audioRef.current as any).mozCaptureStream();
             } else {
                 const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
                 const audioCtx = new AudioContext();
                 const source = audioCtx.createMediaElementSource(audioRef.current);
                 const destination = audioCtx.createMediaStreamDestination();
                 source.connect(destination);
                 source.connect(audioCtx.destination);
                 audioStream = destination.stream;
             }
         } catch (e) {
             console.log("Audio capture error:", e);
         }
      }

      if (audioStream && audioStream.getAudioTracks().length > 0) {
          stream.addTrack(audioStream.getAudioTracks()[0]);
      } else {
          console.warn("No audio track found to add to video.");
      }

      let mimeType = 'video/webm';
      let extension = 'webm';
      if (MediaRecorder.isTypeSupported('video/mp4;codecs=avc1')) {
          mimeType = 'video/mp4;codecs=avc1';
          extension = 'mp4';
      } else if (MediaRecorder.isTypeSupported('video/mp4')) {
          mimeType = 'video/mp4';
          extension = 'mp4';
      } else if (MediaRecorder.isTypeSupported('video/webm;codecs=vp9')) {
          mimeType = 'video/webm;codecs=vp9';
      }
      
      const mediaRecorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5000000 });
      mediaRecorderRef.current = mediaRecorder;
      const chunks: BlobPart[] = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      mediaRecorder.onstop = () => {
        const blob = new Blob(chunks, { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${songTitle.replace(/\s+/g, '-').toLowerCase() || 'player-video'}.${extension}`;
        a.click();
        URL.revokeObjectURL(url);
        setIsExporting(false);
        setExportProgress(100);
      };

      if (audioRef.current) {
         audioRef.current.currentTime = 0;
         audioRef.current.play().catch(e => console.error(e));
         setIsPlaying(true);
      } else {
         setCurrentTime(0);
         setIsPlaying(true);
      }
      
      mediaRecorder.start();

      let isRecordingFrame = false;
      const startTime = Date.now();
      const recordFrame = async () => {
          if (mediaRecorder.state !== 'recording') return;

          if (!isRecordingFrame && playerRef.current) {
              isRecordingFrame = true;
              try {
                  const frameCanvas = await toCanvas(playerRef.current, { 
                      pixelRatio: 720 / playerRef.current.offsetWidth,
                      backgroundColor: '#110F0E',
                      skipFonts: true,
                      style: { transform: 'scale(1)', transformOrigin: 'top left' }
                  });
                  ctx.drawImage(frameCanvas, 0, 0, 720, 1280);
              } catch (e) {
                  // ignore frame errors to maintain loop
              }
              isRecordingFrame = false;
          }
          
          if (audioRef.current && audioUrl) {
              const dur = audioRef.current.duration || 1;
              setExportProgress((audioRef.current.currentTime / dur) * 100);
              if (audioRef.current.ended) {
                  mediaRecorder.stop();
                  return;
              }
          } else {
              // Mock audio case - finish after 15 seconds maximum or duration
              const elapsed = (Date.now() - startTime) / 1000;
              const maxDur = Math.min(duration, 15); // limit mock export to 15s to avoid freezing
              setExportProgress((elapsed / maxDur) * 100);
              if (elapsed >= maxDur) {
                  mediaRecorder.stop();
                  return;
              }
          }
          
          requestAnimationFrame(recordFrame);
      };

      recordFrame();

    } catch (err: any) {
      console.error("Error starting direct export:", err);
      alert("Failed to export video. Error: " + err.message);
      setIsExporting(false);
    }
  };

  const stopDirectVideoExport = () => {
    setIsExporting(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current.stream.getTracks().forEach(t => t.stop());
    }
  };

  const downloadPlayerScreen = async () => {
    if (playerRef.current) {
      try {
        const canvas = await html2canvas(playerRef.current, {
          scale: 2, // Higher resolution
          useCORS: true,
          backgroundColor: '#110F0E'
        });
        const dataUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.download = `${songTitle.replace(/\s+/g, '-').toLowerCase() || 'player-screen'}.png`;
        link.href = dataUrl;
        link.click();
      } catch (err) {
        console.error("Error generating image:", err);
      }
    }
  };

  const formatTime = (seconds: number) => {
    if (!Number.isFinite(seconds) || isNaN(seconds)) return "0:00";
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen bg-[#110F0E] text-[#F2EFE8] font-sans flex flex-col lg:flex-row overflow-hidden selection:bg-[#A64D3F]/30 relative">
      
      {/* EXPORTING OVERLAY */}
      {isExporting && (
        <div className="absolute inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-6 text-white backdrop-blur-md">
           <h2 className="text-2xl font-bold mb-4 uppercase tracking-widest text-[#A64D3F]">Recording Video</h2>
           
           <div className="w-full max-w-lg bg-[#1A1816] rounded-[2rem] p-8 border border-[#F2EFE8]/10 flex flex-col items-center justify-center space-y-6 shadow-2xl relative overflow-hidden">
               <div className="absolute top-0 inset-x-0 h-1 bg-[#F2EFE8]/10 origin-left">
                  <div 
                    className="h-full bg-[#A64D3F] transition-all duration-300 ease-out" 
                    style={{ width: `${exportProgress}%` }}
                  />
               </div>
               
               <p className="text-sm text-[#F2EFE8]/80 leading-relaxed text-center">
                   Capturing frames directly... Please wait until the song finishes playing. Do not close or minimize this tab.
               </p>
               
               <div className="text-4xl font-mono font-bold text-white">
                  {Math.round(exportProgress)}%
               </div>
               
               <button 
                  onClick={stopDirectVideoExport}
                  className="mt-4 px-6 py-3 bg-[#F2EFE8]/5 text-white/50 rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-[#F2EFE8]/10 hover:text-white transition-colors"
                >
                    Cancel Forcefully
                </button>
           </div>
        </div>
      )}

      {/* SYNC MODE OVERLAY */}
      {isSyncMode && (
        <div className="absolute inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-6 text-white backdrop-blur-md">
           <h2 className="text-2xl font-bold mb-4 uppercase tracking-widest text-[#A64D3F]">Lyric Sync Studio</h2>
           
           <div className="w-full max-w-lg bg-[#1A1816] rounded-[2rem] p-8 border border-[#F2EFE8]/10 flex flex-col items-center text-center space-y-8 shadow-2xl relative overflow-hidden">
              <div className="absolute top-0 inset-x-0 h-1 bg-[#F2EFE8]/10 origin-left">
                <div className="h-full bg-[#A64D3F] transition-all duration-300" style={{ width: `${(syncCurrentIndex / syncPendingLines.length) * 100}%` }} />
              </div>

              <div className="space-y-4 w-full">
                <div className="text-xs font-bold uppercase tracking-widest text-[#A64D3F] mb-4 bg-[#A64D3F]/10 py-3 px-4 rounded-xl border border-[#A64D3F]/20">
                   <span className="block mb-1">Instructions:</span>
                   <span className="text-[#F2EFE8]/90 font-normal normal-case tracking-normal text-sm leading-relaxed">
                   Listen to the song. Tap the large button below <strong>exactly</strong> when the singer starts singing the white highlighted line.
                   </span>
                </div>
                
                {/* Previous Line */}
                <div className="h-8 flex items-end justify-center w-full opacity-30 text-sm italic truncate">
                  {syncCurrentIndex > 0 ? syncPendingLines[syncCurrentIndex - 1] : ""}
                </div>

                {/* Current Active Line to Sync */}
                <div className="bg-[#F2EFE8]/10 border border-[#F2EFE8]/20 rounded-2xl p-6 w-full text-2xl font-serif text-white font-medium text-center drop-shadow-md">
                  {syncPendingLines[syncCurrentIndex]}
                </div>

                {/* Next Up */}
                <div className="h-8 flex items-start justify-center w-full opacity-50 text-sm truncate pt-2">
                  {syncCurrentIndex < syncPendingLines.length - 1 ? syncPendingLines[syncCurrentIndex + 1] : ""}
                </div>
              </div>

              <button 
                onClick={handleSyncNextLine}
                className="w-full h-32 mt-2 bg-gradient-to-b from-[#A64D3F] to-[#7A362B] hover:from-[#B65D4F] hover:to-[#8A463B] text-white rounded-2xl text-2xl font-black uppercase tracking-widest shadow-2xl shadow-[#A64D3F]/20 flex flex-col items-center justify-center gap-2 active:scale-[0.96] transition-all border border-white/10"
              >
                  <span className="drop-shadow-md">TAP HERE</span>
                  <span className="text-xs opacity-90 font-normal normal-case tracking-normal">exactly when the line starts</span>
              </button>
              
              <div className="flex w-full justify-between pt-4 border-t border-[#F2EFE8]/10 text-xs uppercase tracking-widest font-semibold">
                <button 
                  onClick={handleUndoSyncLine} 
                  disabled={syncCurrentIndex === 0}
                  className="text-[#F2EFE8]/60 hover:text-white transition-colors disabled:opacity-20 cursor-pointer p-2 -ml-2"
                >
                    Undo Last Line
                </button>
                <button onClick={cancelSyncMode} className="text-[#A64D3F] hover:text-[#B65D4F] transition-colors p-2 -mr-2">
                    Save & Exit
                </button>
              </div>
           </div>
        </div>
      )}

      {/* Hidden Audio Element */}
      {audioUrl && (
        <audio 
          ref={audioRef}
          src={audioUrl}
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={handleLoadedMetadata}
          onEnded={() => setIsPlaying(false)}
          onError={handleError}
        />
      )}
      
      {/* 📱 LEFT COLUMN: The Mockup (9:16 Instagram Reel Format) */}
      <div className="flex-1 flex items-center justify-center p-8 lg:p-12 relative overflow-hidden">
        
        {/* Subtle decorative glow behind the phone */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-[#A64D3F] rounded-full blur-[120px] opacity-15 pointer-events-none -z-10" />

        {/* 9:16 Mobile Container */}
        <div 
          ref={playerRef}
          className="w-full max-w-[360px] aspect-[9/16] border border-[#F2EFE8]/10 rounded-[48px] shadow-2xl flex flex-col items-center relative z-10 overflow-hidden bg-cover bg-center"
          style={{ backgroundImage: `url(${currentBg})` }}
        >

          {/* Subtle gradient overlay for better text readability */}
          <div className="absolute inset-0 bg-gradient-to-b from-[#110F0E]/40 via-transparent to-[#110F0E]/80 z-0"></div>

          {/* Player Content Layer */}
          <div className="absolute inset-0 flex flex-col p-8 z-10">
            
            {/* Top Bar Navigation - Kept at top */}
            <div className="w-full flex justify-between items-center">
              <button className="opacity-60 hover:opacity-100 transition-opacity">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6"/></svg>
              </button>
              {/* Custom Brand Logo */}
              <TransparentLogo 
                src={customLogo} 
                className="h-12 w-auto object-contain drop-shadow-md"
              />
              <button className="opacity-60 hover:opacity-100 transition-opacity">
                <MoreHorizontal size={24} />
              </button>
            </div>

            {/* Spacer to push everything else to the bottom, allowing the background silhouette to be clearly visible */}
            <div className="flex-grow"></div>

            <div className="w-[90%] bg-[#110F0E]/40 backdrop-blur-md border border-[#F2EFE8]/10 rounded-2xl px-3 py-2 mb-2 mx-auto">
              {/* Song Info */}
              <div className="w-full text-center relative flex justify-center items-center">
                <h1 className="text-2xl font-serif font-medium italic tracking-tight drop-shadow-md leading-tight text-center truncate max-w-full px-2">
                  {songTitle}
                </h1>
              </div>

              {/* Subtle, Minimalist Audio Visualizer */}
              <div className="flex items-end justify-center gap-1.5 h-7 mt-2 mb-1" title={isPlaying ? "Playing melody" : "Paused"}>
                {Array.from({ length: 11 }).map((_, idx) => {
                  const durations = ["1.1s", "1.5s", "0.9s", "1.3s", "1.6s", "0.8s", "1.4s", "1.0s", "1.2s", "0.7s", "1.1s"];
                  const delays = ["-0.1s", "-0.4s", "-0.2s", "-0.7s", "-0.3s", "-0.5s", "-0.6s", "-0.8s", "-0.9s", "-0.2s", "-0.5s"];
                  const restingHeights = ["6px", "8px", "5px", "7px", "8px", "4px", "6px", "5px", "7px", "4px", "6px"];
                  
                  return (
                    <div
                      key={idx}
                      className="w-[3px] rounded-full transition-all duration-300"
                      style={{
                        height: isPlaying ? undefined : restingHeights[idx],
                        opacity: isPlaying ? undefined : 0.25,
                        backgroundColor: isPlaying ? undefined : "#A64D3F",
                        animation: isPlaying ? `viz-bounce-${idx} ${durations[idx]} ease-in-out infinite alternate` : "none",
                        animationDelay: isPlaying ? delays[idx] : undefined,
                      }}
                    />
                  );
                })}
              </div>

              {/* Lyrics Display */}
              <div className="w-full text-center mt-1 min-h-[36px] flex flex-col justify-center items-center">
                <AnimatePresence mode="wait">
                  {lyrics.length > 0 && activeLyricIndex >= 0 && (
                    <motion.div 
                      key={activeLyricIndex}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -5, transition: { duration: 0.2 } }}
                      className="text-sm font-sans font-medium tracking-wide text-white/90 text-center drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] flex flex-wrap justify-center gap-x-1"
                    >
                      {lyrics[activeLyricIndex].text.split(' ').map((word, i) => (
                        <motion.span
                          key={i}
                          initial={{ opacity: 0, filter: 'blur(4px)' }}
                          animate={{ opacity: 1, filter: 'blur(0px)' }}
                          transition={{ delay: i * 0.15 + 0.2, duration: 0.8, ease: "easeOut" }}
                        >
                          {word}
                        </motion.span>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Progress Bar Area */}
            <div className="w-full space-y-4 mb-8">
              <div 
                className="h-1.5 w-full bg-[#F2EFE8]/10 rounded-full relative overflow-hidden cursor-pointer group"
                onClick={handleSeek}
              >
                <div className="absolute h-full w-full bg-[#F2EFE8]/5 hover:bg-[#F2EFE8]/10 transition-colors pointer-events-none" />
                <motion.div 
                  className="absolute h-full bg-[#E6BFA8] rounded-full top-0 left-0 pointer-events-none group-hover:brightness-110 transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <div className="flex justify-between text-[11px] opacity-40 font-mono tracking-tighter">
                <span>{formatTime(currentTime)}</span>
                <span>{formatTime(duration)}</span>
              </div>
            </div>

            {/* Playback Controls */}
            <div className="w-full flex justify-between items-center px-4">
              <button className="opacity-60 hover:opacity-100 transition-opacity">
                <Shuffle size={20} />
              </button>
              <button 
                className="opacity-60 hover:opacity-100 transition-opacity"
                onClick={() => skipTime(-10)}
              >
                <SkipBack size={28} fill="currentColor" />
              </button>
              
              {/* Play/Pause Button */}
              <motion.button 
                whileTap={{ scale: 0.9 }}
                onClick={() => setIsPlaying(!isPlaying)}
                className="w-20 h-20 bg-[#F2EFE8] text-[#110F0E] rounded-full flex items-center justify-center shadow-xl hover:scale-105 transition-transform shrink-0"
              >
                {isPlaying ? (
                  <Pause size={32} fill="currentColor" />
                ) : (
                  <Play size={32} fill="currentColor" className="ml-1" />
                )}
              </motion.button>

              <button 
                className="opacity-60 hover:opacity-100 transition-opacity"
                onClick={() => skipTime(10)}
              >
                <SkipForward size={28} fill="currentColor" />
              </button>
              <button className="opacity-60 hover:opacity-100 transition-opacity">
                <Repeat size={20} />
              </button>
            </div>

            {/* Bottom Brand Credits */}
            <div className="mt-auto flex justify-center w-full pb-4">
               <div className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-[0.2em] text-[#F5F5F7]/40 hover:text-[#F5F5F7]/70 transition-colors cursor-default select-none whitespace-nowrap">
                 A Heart 2 Hertz Production
               </div>
            </div>

          </div>
        </div>
      </div>

      {/* 🚀 RIGHT COLUMN: Information, Prompts & Tips */}
      <div className="flex-1 overflow-y-auto w-full p-8 lg:p-12 bg-[#161311] border-t lg:border-t-0 lg:border-l border-[#F2EFE8]/5 flex flex-col custom-scrollbar">
        <div className="max-w-xl mx-auto w-full space-y-12">
          
          <header className="mb-12">
            <div className="text-[#A64D3F] text-xs font-bold tracking-[0.3em] uppercase mb-2">Project Asset v2.0</div>
            <h1 className="text-4xl font-serif mb-3">
              Heart 2 Hertz <span className="font-sans font-light italic text-[#F2EFE8]/70">Interface</span>
            </h1>
            <p className="text-[#F2EFE8]/60 leading-relaxed font-light mt-4 mb-6">
              Here is your custom, Instagram-ready minimalist audio player. It uses modern glassmorphism overlaid on an abstract background. Use the interface on the left to screen-record directly for your stories and reels!
            </p>
            
            <input 
              type="file" 
              accept="audio/*" 
              ref={fileInputRef} 
              onChange={handleFileUpload} 
              className="hidden"
            />
            
            <button 
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-2 bg-[#A64D3F] hover:bg-[#8e4236] text-white px-6 py-3 rounded-full transition-all hover:scale-105 active:scale-95 uppercase tracking-widest text-xs font-semibold shadow-lg shadow-[#A64D3F]/20 w-fit"
            >
               <Upload size={16} />
               {audioUrl ? "Change Song File" : "Upload Your Song"}
            </button>
            
            <div className="mt-8 space-y-4 max-w-sm">
              <div>
                <label className="text-xs uppercase tracking-widest text-[#F2EFE8]/40 mb-2 font-semibold block">Song Title</label>
                <input 
                  type="text" 
                  value={songTitle} 
                  onChange={(e) => setSongTitle(e.target.value)}
                  className="w-full bg-[#1A1816]/80 border border-[#F2EFE8]/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#A64D3F]/50 transition-colors"
                />
              </div>

              <div>
                <div className="flex justify-between items-center mb-2">
                  <label className="text-xs uppercase tracking-widest text-[#F2EFE8]/40 font-semibold">Background Slideshow</label>
                  {backgrounds.length > 0 && backgrounds[0] !== bgImage && (
                    <button 
                      onClick={() => setBackgrounds([bgImage])}
                      className="text-[10px] text-[#A64D3F] hover:text-[#B65D4F] uppercase tracking-widest transition-colors font-bold"
                    >
                      Clear All
                    </button>
                  )}
                </div>
                <input 
                  type="file" 
                  accept="image/*" 
                  multiple
                  ref={bgInputRef} 
                  onChange={handleBgUpload} 
                  className="hidden"
                />
                <button 
                  onClick={() => bgInputRef.current?.click()}
                  className="flex items-center gap-2 bg-[#F2EFE8]/5 hover:bg-[#F2EFE8]/10 text-[#F2EFE8] px-6 py-3 rounded-xl transition-all text-sm w-full justify-center border border-[#F2EFE8]/10"
                >
                   <Upload size={14} />
                   {backgrounds.length > 0 && backgrounds[0] !== bgImage 
                      ? `Add More Photos (${backgrounds.length} added)` 
                      : "Upload Slideshow Photos"}
                </button>
              </div>

              <div>
                <label className="text-xs uppercase tracking-widest text-[#F2EFE8]/40 mb-2 font-semibold block">Lyrics</label>
                <div className="space-y-3">
                  <textarea 
                    value={rawLyricsText}
                    onChange={(e) => setRawLyricsText(e.target.value)}
                    placeholder="Paste your raw lyrics here..."
                    className="w-full bg-[#1A1816]/80 border border-[#F2EFE8]/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-[#A64D3F]/50 transition-colors h-24 resize-y text-[#F2EFE8]"
                  />
                  <div className="flex gap-2">
                    <button 
                      onClick={startSyncMode}
                      disabled={!rawLyricsText.trim() || !audioUrl}
                      className="flex-1 flex items-center gap-2 bg-[#F2EFE8] text-[#110F0E] px-4 py-3 rounded-xl transition-all text-xs font-bold w-full justify-center disabled:opacity-50 hover:bg-white active:scale-95"
                    >
                       <Play size={14} fill="currentColor" />
                       Sync Lyrics
                    </button>
                    
                    <div className="relative">
                      <input 
                        type="file" 
                        accept=".lrc,.txt,text/plain" 
                        ref={lyricsInputRef} 
                        onChange={handleLyricsUpload} 
                        className="hidden"
                      />
                      <button 
                        onClick={() => lyricsInputRef.current?.click()}
                        className="flex items-center gap-2 bg-[#F2EFE8]/5 hover:bg-[#F2EFE8]/10 text-[#F2EFE8] px-4 py-3 rounded-xl transition-all text-xs w-full justify-center border border-[#F2EFE8]/10 active:scale-95 whitespace-nowrap"
                        title="Upload .lrc file instead"
                      >
                         <Upload size={14} />
                         Upload .lrc
                      </button>
                    </div>
                  </div>
                  <p className="text-[10px] text-[#F2EFE8]/40 leading-relaxed italic">
                    Paste lyrics & click "Sync Lyrics" to tap along as the song plays, or upload a pre-made .lrc file.
                  </p>
                </div>
              </div>

              <div className="pt-6 mt-6 border-t border-[#F2EFE8]/10 space-y-3">
                <button 
                  onClick={downloadPlayerScreen}
                  className="flex items-center justify-center gap-2 bg-[#F2EFE8]/5 hover:bg-[#F2EFE8]/10 text-[#F2EFE8] px-6 py-4 rounded-xl transition-all text-xs font-bold w-full border border-[#F2EFE8]/10 active:scale-95 uppercase tracking-widest"
                >
                   <Download size={16} />
                   Download Image
                </button>
                <button 
                  onClick={startDirectVideoExport}
                  className="flex items-center gap-2 bg-gradient-to-r from-[#A64D3F] to-[#7A362B] hover:from-[#B65D4F] hover:to-[#8A463B] text-white px-6 py-4 rounded-xl transition-all text-sm font-bold w-full justify-center shadow-lg shadow-[#A64D3F]/20 active:scale-95 uppercase tracking-widest"
                >
                   <Video size={16} />
                   Download Video
                </button>
              </div>
            </div>
          </header>

          <section className="mb-10">
            <h3 className="text-sm uppercase tracking-widest text-[#F2EFE8]/40 mb-4 font-semibold">
              1. AI Image Prompts
            </h3>
            <div className="space-y-4">
              <div className="p-4 bg-[#F2EFE8]/5 border border-[#F2EFE8]/10 rounded-2xl">
                <span className="text-[10px] text-[#A64D3F] font-bold block mb-1 uppercase">Vintage Cinematic</span>
                <p className="text-sm leading-relaxed text-[#F2EFE8]/70 italic select-all">
                  "Cinematic, romantic vinyl record cover art. Nostalgic film grain, muted terracotta and warm mustard tones, elegant timeless aesthetic, moody studio lighting, highly detailed."
                </p>
              </div>

              <div className="p-4 bg-[#F2EFE8]/5 border border-[#F2EFE8]/10 rounded-2xl">
                <span className="text-[10px] text-[#D4A35B] font-bold block mb-1 uppercase">Warm Minimalist</span>
                <p className="text-sm leading-relaxed text-[#F2EFE8]/70 italic select-all">
                  "Abstract minimalist background, soft grainy gradients of deep warm brown, rich rust red, and dusty gold. Subtle retro noise texture, elegant backdrop, 9:16 vertical aspect ratio."
                </p>
              </div>
            </div>
          </section>

          <section className="flex-grow">
            <h3 className="text-sm uppercase tracking-widest text-[#F2EFE8]/40 mb-4 font-semibold">
              2. Instagram Reel Optimization Tips
            </h3>
            <ul className="space-y-4">
              {[
                { title: 'Nostalgic Film Grain', desc: 'Add a subtle 35mm film grain overlay or dust & scratches effect in CapCut to match the brand\'s vintage aesthetic.' },
                { title: 'Elegant Typography', desc: 'When adding text in Instagram, use the Serif font option. Highlight key emotional words in italics just like the brand posts.' },
                { title: 'Warm Color Grading', desc: 'Ensure any background video has warm, moody color grading (boost the shadows towards brown/red) before placing the player UI over it.' },
                { title: 'Intimate Pacing', desc: 'Keep transitions slow and smooth. This brand is about deep emotions, so avoid hyper-fast trendy cuts.' }
              ].map((tip, i) => (
                <li key={i} className="flex items-start gap-3">
                  <div className="min-w-[6px] h-[6px] bg-[#A64D3F] rounded-full mt-2"></div>
                  <p className="text-sm text-[#F2EFE8]/80">
                    <span className="font-bold text-[#F2EFE8]">{tip.title}:</span> {tip.desc}
                  </p>
                </li>
              ))}
            </ul>
          </section>

          <section className="flex-grow">
             <h3 className="text-sm uppercase tracking-widest text-[#F2EFE8]/40 mb-4 font-semibold">
              3. Implementation Notes (CSS/HTML)
            </h3>
            <p className="text-[#F2EFE8]/60 text-sm font-light leading-relaxed mb-4">
              To recreate this look in pure HTML/CSS without React, combine standard absolute positioning with CSS backdrop filters. Here is the core structure for the wrapper:
            </p>
            <pre className="bg-black border border-white/10 rounded-xl p-4 overflow-x-auto text-xs font-mono text-white/60">
{`.player-container {
  aspect-ratio: 9/16;
  width: 100%;
  max-width: 360px;
  border-radius: 2.5rem;
  overflow: hidden;
  position: relative;
  /* background-image goes here */
}

.glass-overlay {
  position: absolute;
  inset: 0;
  background-color: rgba(0, 0, 0, 0.4);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px); /* Safari support */
}`}
            </pre>
          </section>

          <footer className="pt-8 border-t border-[#F2EFE8]/10 text-[10px] text-[#F2EFE8]/30 tracking-widest uppercase">
            © 2024 Heart 2 Hertz | India's 1st Custom Song Company
          </footer>

        </div>
      </div>
      
    </div>
  );
}

