type TabErrorProps = {
   message: string;
};

export default function TabError({ message }: TabErrorProps) {
   return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-center text-sm font-medium text-red-700">
         {message}
      </div>
   );
}
