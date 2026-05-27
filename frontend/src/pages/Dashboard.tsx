const Dashboard = () => {
   return (
      <div>
         <h1 className="text-3xl font-bold text-blue-950">
            Dashboard
         </h1>

         <div className="grid grid-cols-3 gap-6 mt-8">
            <div className="bg-white p-6 rounded-2xl shadow">
               Card 1
            </div>

            <div className="bg-white p-6 rounded-2xl shadow">
               Card 2
            </div>

            <div className="bg-white p-6 rounded-2xl shadow">
               Card 3
            </div>
         </div>
      </div>
   );
}

export default Dashboard;

