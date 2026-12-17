export default function PageLoader() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] w-full max-w-3xl mx-auto px-4 gap-6 animate-fade-in">
      <div className="relative flex items-center justify-center">
        <div className="absolute w-16 h-16 bg-indigo-600/20 rounded-full blur-xl animate-pulse"></div>
        <span className="loading loading-spinner loading-lg text-indigo-500 relative z-10"></span>
      </div>
      <div className="w-full max-w-md space-y-2.5 animate-pulse">
        <div className="h-3 w-2/3 mx-auto bg-base-content/10 rounded-full"></div>
        <div className="h-2.5 w-1/2 mx-auto bg-base-content/5 rounded-full"></div>
      </div>
      <p className="text-xs font-medium text-base-content/40 tracking-wider uppercase">
        Yükleniyor...
      </p>
    </div>
  );
}
