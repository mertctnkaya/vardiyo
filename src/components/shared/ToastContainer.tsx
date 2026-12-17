import { useToastStore } from '../../store/useToastStore';

export default function ToastContainer() {
  const { toasts, removeToast } = useToastStore();

  return (
    <div className="fixed inset-x-0 top-4 z-[99999] flex flex-col items-center gap-2 px-4 pointer-events-none">
      {toasts.map((toast) => {
        let alertClass = 'bg-indigo-950/95 text-indigo-100 border-indigo-500/50';
        let icon = (
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" className="stroke-current shrink-0 w-6 h-6"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
        );

        if (toast.type === 'success') {
          alertClass = 'bg-emerald-950/95 text-emerald-100 border-emerald-500/50';
          icon = (
            <svg xmlns="http://www.w3.org/2000/svg" className="stroke-current shrink-0 h-6 w-6" fill="none" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
          );
        } else if (toast.type === 'error') {
          alertClass = 'bg-red-950/95 text-red-100 border-red-500/50';
          icon = (
            <svg xmlns="http://www.w3.org/2000/svg" className="stroke-current shrink-0 h-6 w-6" fill="none" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
          );
        } else if (toast.type === 'warning') {
          alertClass = 'bg-amber-950/95 text-amber-100 border-amber-500/50';
          icon = (
            <svg xmlns="http://www.w3.org/2000/svg" className="stroke-current shrink-0 h-6 w-6" fill="none" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" /></svg>
          );
        }

        return (
          <div
            key={toast.id}
            className={`w-full max-w-sm rounded-xl px-4 py-3 ${alertClass} shadow-2xl backdrop-blur-md border animate-fade-in pointer-events-auto flex items-center gap-3 cursor-pointer`}
            onClick={() => removeToast(toast.id)}
          >
            {icon}
            <span className="font-semibold text-sm leading-snug break-words">{toast.message}</span>
          </div>
        );
      })}
    </div>
  );
}

