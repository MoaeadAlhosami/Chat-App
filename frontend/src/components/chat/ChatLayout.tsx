import { useState } from 'react';
import { FiMenu, FiX } from 'react-icons/fi';

type Props = {
  sidebar?: React.ReactNode;
  header?: React.ReactNode;
  messages?: React.ReactNode;
  composer?: React.ReactNode;
};

export default function ChatLayout({ sidebar, header, messages, composer }: Props) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <div className="w-full h-screen bg-gray-50 dark:bg-gray-900 flex">
      {/* Mobile overlay backdrop */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 md:hidden" 
          onClick={() => setSidebarOpen(false)} 
        />
      )}

      {/* Sidebar */}
      <aside className={`
        fixed md:relative z-50 md:z-auto
        w-80 md:w-80 h-full
        transform transition-transform duration-300 ease-in-out
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
      `}>
        {/* Mobile close button */}
        <div className="md:hidden absolute top-4 right-4 z-10">
          <button
            onClick={() => setSidebarOpen(false)}
            className="w-8 h-8 rounded-full bg-gray-800 text-white flex items-center justify-center"
          >
            <FiX className="w-4 h-4" />
          </button>
        </div>
        {sidebar}
      </aside>

      {/* Main content */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Header with mobile menu button */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setSidebarOpen(true)}
            className="md:hidden w-10 h-10 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center justify-center transition-colors ml-4"
          >
            <FiMenu className="w-5 h-5 text-gray-600 dark:text-gray-400" />
          </button>
          <div className="flex-1">
            {header}
          </div>
        </div>

        {/* Messages area */}
        <div className="flex-1 overflow-auto bg-gray-100 dark:bg-gray-900">
          {messages}
        </div>

        {/* Composer */}
        <div className="bg-gray-50 dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 p-4">
          {composer}
        </div>
      </main>
    </div>
  );
}


