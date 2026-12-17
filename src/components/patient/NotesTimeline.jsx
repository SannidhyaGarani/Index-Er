import React, { useState } from 'react';
import { MessageSquare, Mic, MicOff, Send, Clock, User } from 'lucide-react';

export const NotesTimeline = ({ notes, onAddNote }) => {
  const [noteText, setNoteText] = useState('');
  const [isRecording, setIsRecording] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    onAddNote(noteText.trim());
    setNoteText('');
  };

  const handleMicToggle = () => {
    if (!isRecording) {
      setIsRecording(true);
      // Mock voice input
      const demoVoicePhrases = [
        "Patient reassessed after 1 hour. Vitals stable, breathing comfortably on room air. Plan to observe for 2 more hours.",
        "Orthopaedics consultant reviewed X-rays. Advised conservative management with slab splint and analgesics.",
        "Urine output adequate at 60ml/hr. No fresh bleeding observed from wound dressing. Continue monitoring."
      ];
      const randomPhrase = demoVoicePhrases[Math.floor(Math.random() * demoVoicePhrases.length)];
      setTimeout(() => {
        setNoteText((prev) => (prev ? `${prev} ${randomPhrase}` : randomPhrase));
        setIsRecording(false);
      }, 1500);
    } else {
      setIsRecording(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Add Note Input Area */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="relative">
            <textarea
              rows={3}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Write clinical progress note or press mic for voice dictation..."
              className="w-full p-3.5 pr-12 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white focus:ring-2 focus:ring-medical-500"
            />
            {/* Mic UI button */}
            <button
              type="button"
              onClick={handleMicToggle}
              className={`absolute right-3 bottom-3 p-2.5 rounded-full transition-all min-h-[44px] min-w-[44px] flex items-center justify-center ${
                isRecording
                  ? 'bg-red-500 text-white animate-pulse shadow-md ring-4 ring-red-400/30'
                  : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-medical-100 hover:text-medical-600'
              }`}
              title={isRecording ? 'Listening...' : 'Voice Dictation'}
              aria-label="Voice input"
            >
              {isRecording ? <Mic className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {isRecording ? 'Listening to speech...' : 'Press Mic for voice dictation'}
            </span>
            <button
              type="submit"
              disabled={!noteText.trim()}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-medical-600 hover:bg-medical-700 text-white rounded-xl shadow-sm disabled:opacity-50 min-h-[44px]"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Post Note</span>
            </button>
          </div>
        </form>
      </div>

      {/* Vertical Timeline */}
      <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-3 before:bottom-3 before:w-0.5 before:bg-slate-200 dark:before:bg-slate-800">
        {notes.map((note) => (
          <div key={note.id} className="relative group">
            {/* Timeline Dot */}
            <div className="absolute -left-6 top-1.5 w-3.5 h-3.5 rounded-full bg-medical-500 ring-4 ring-white dark:ring-slate-950" />

            {/* Note Content Card */}
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-medical-600 dark:text-medical-400" />
                  {note.author}
                </span>
                <span className="text-slate-400 font-mono flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {note.time}
                </span>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300 font-medium leading-relaxed">
                {note.text}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

