export default function TabLoadingSpinner() {
   return (
      <div className="flex h-40 items-center justify-center">
         <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-gray border-t-primary" />
      </div>
   );
}
