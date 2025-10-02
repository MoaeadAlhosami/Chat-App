import { FiSearch, FiMoreVertical } from 'react-icons/fi';

type Props = {
  title?: string | null;
  subtitle?: string | null;
  online?: boolean;
  onSearch?: () => void;
  onMore?: () => void;
  searchOpen?: boolean;
  searchQuery?: string;
  searchCount?: number;
  searchIndex?: number;
  onSearchChange?: (query: string) => void;
  onSearchNav?: (direction: number) => void;
  onSearchClose?: () => void;
};

export default function ChatHeader({ 
  title, subtitle, online, onSearch, onMore, 
  searchOpen, searchQuery, searchCount, searchIndex, 
  onSearchChange, onSearchNav, onSearchClose 
}: Props) {
  return (
    <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
      <div className="flex items-center gap-4 px-4 py-3">
        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 text-white flex items-center justify-center text-sm font-semibold shadow-sm">
          {(title || '?').slice(0,1).toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="truncate font-semibold text-gray-900 dark:text-gray-100">{title || 'Select a peer'}</h2>
            <div className={`w-2 h-2 rounded-full ${online ? 'bg-green-500' : 'bg-gray-400'}`}></div>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
            {subtitle || (online ? 'Online now' : 'Last seen recently')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            className="w-9 h-9 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center justify-center transition-colors"
            onClick={onSearch}
            aria-label="Search in chat"
          >
            <FiSearch className="w-4 h-4 text-gray-600 dark:text-gray-400" />
          </button>
          <button
            className="w-9 h-9 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center justify-center transition-colors"
            onClick={onMore}
            aria-label="More options"
          >
            <FiMoreVertical className="w-4 h-4 text-gray-600 dark:text-gray-400" />
          </button>
        </div>
      </div>
      
      {/* Search Bar */}
      {searchOpen && (
        <div className="px-4 pb-3">
          <div className="flex items-center gap-3 p-3 rounded-xl bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
            <input
              className="flex-1 bg-white dark:bg-gray-700 outline-none px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              placeholder="Search in conversation..."
              value={searchQuery || ''}
              onChange={(e) => onSearchChange?.(e.target.value)}
            />
            <span className="text-xs text-gray-600 dark:text-gray-400 min-w-[60px] text-center">
              {(searchCount || 0) > 0 ? `${(searchIndex || 0)+1}/${searchCount}` : '0 results'}
            </span>
            <button 
              onClick={() => onSearchNav?.(-1)} 
              disabled={(searchCount || 0) === 0}
              className="w-8 h-8 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 flex items-center justify-center transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              ↑
            </button>
            <button 
              onClick={() => onSearchNav?.(1)} 
              disabled={(searchCount || 0) === 0}
              className="w-8 h-8 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 flex items-center justify-center transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              ↓
            </button>
            <button 
              onClick={onSearchClose}
              className="w-8 h-8 rounded-lg hover:bg-red-100 dark:hover:bg-red-900/30 text-red-600 dark:text-red-400 flex items-center justify-center transition-colors"
            >
              ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
}


