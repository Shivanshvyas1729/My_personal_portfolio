import { Search, X, SlidersHorizontal, Star } from "lucide-react";
import { useEffect, useState } from "react";

interface FilterBarProps {
  categories: string[];
  activeCategory: string;
  setActiveCategory: (cat: string) => void;
  
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  
  availableTags: string[];
  selectedTags: string[];
  toggleTag: (tag: string) => void;
  
  sortOption: string;
  setSortOption: (sort: string) => void;
  
  showFeaturedOnly: boolean;
  setShowFeaturedOnly: (show: boolean) => void;
  
  resetFilters: () => void;

  pageSize: number;
  setPageSize: (size: number) => void;
}

export function FilterBar({
  categories,
  activeCategory,
  setActiveCategory,
  searchQuery,
  setSearchQuery,
  availableTags,
  selectedTags,
  toggleTag,
  sortOption,
  setSortOption,
  showFeaturedOnly,
  setShowFeaturedOnly,
  resetFilters,
  pageSize,
  setPageSize
}: FilterBarProps) {
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [customVal, setCustomVal] = useState(String(pageSize));

  // Debounced search
  useEffect(() => {
    const handler = setTimeout(() => {
      setSearchQuery(localSearch);
    }, 300);
    return () => clearTimeout(handler);
  }, [localSearch, setSearchQuery]);

  // Sync if reset happens externally
  useEffect(() => {
    setLocalSearch(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    setCustomVal(String(pageSize));
  }, [pageSize]);

  const activeFilterCount = (activeCategory !== "All" ? 1 : 0) + selectedTags.length + (showFeaturedOnly ? 1 : 0) + (searchQuery ? 1 : 0);

  return (
    <div className="sticky top-16 z-40 bg-background/95 backdrop-blur-sm pb-4 pt-3 -mx-4 px-4 md:mx-0 md:px-0 border-b border-border mb-6">
      <div className="flex flex-col gap-3.5">
        
        {/* Top Row: Search & Category Scroll */}
        <div className="flex flex-col md:flex-row gap-3 items-center justify-between">
          
          {/* Categories */}
          <div className="flex gap-1.5 overflow-x-auto w-full md:w-auto pb-2 md:pb-0 hide-scrollbar">
            {categories.map(cat => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`whitespace-nowrap px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors border ${
                  activeCategory === cat 
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card text-muted-foreground border-border hover:text-foreground hover:border-foreground/30"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Search & Sort */}
          <div className="flex w-full md:w-auto gap-2 items-center">
            <div className="relative flex-1 md:w-[240px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <input 
                type="text" 
                placeholder="Search posts..." 
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                className="w-full bg-card border border-border rounded-md pl-8 pr-8 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors"
               />
               {localSearch && (
                 <button onClick={() => setLocalSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                   <X size={13} />
                 </button>
               )}
            </div>
            
            <div className="relative">
               <select 
                value={sortOption}
                onChange={(e) => setSortOption(e.target.value)}
                className="appearance-none bg-card border border-border rounded-md pl-8 pr-7 py-1.5 text-xs text-foreground focus:outline-none focus:border-primary transition-colors cursor-pointer"
               >
                 <option value="latest">Latest</option>
                 <option value="oldest">Oldest</option>
                 <option value="relevant">Relevant</option>
                 <option value="longest">Longest</option>
               </select>
               <SlidersHorizontal className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Bottom Row: Tags & Toggles */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button 
            onClick={() => setShowFeaturedOnly(!showFeaturedOnly)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
              showFeaturedOnly 
                ? "bg-primary/10 text-primary border-primary/30" 
                : "bg-card text-muted-foreground border-border hover:text-foreground"
            }`}
          >
            <Star size={13} className={showFeaturedOnly ? "fill-primary" : ""} /> Featured
          </button>

          {/* Real-time Page Size Selector */}
          <div className="flex items-center gap-1.5 bg-card border border-border p-0.5 rounded-md text-xs text-muted-foreground select-none shrink-0 flex-wrap sm:flex-nowrap">
            <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 text-muted-foreground">Per Page</span>
            <div className="flex gap-0.5">
              {[6, 16, 100].map(size => (
                <button
                  key={size}
                  type="button"
                  onClick={() => setPageSize(size)}
                  className={`px-2 py-0.5 rounded text-[11px] font-mono font-medium transition-colors cursor-pointer ${
                    pageSize === size 
                      ? "bg-primary text-primary-foreground" 
                      : "hover:bg-secondary text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>
            <div className="h-3.5 w-px bg-border/50 mx-0.5 hidden sm:block"></div>
            <div className="flex items-center gap-1 pr-1">
              <span className="text-[9px] font-semibold text-muted-foreground/60">Custom:</span>
              <input
                type="number"
                min="1"
                max="500"
                value={customVal}
                onChange={(e) => {
                  const str = e.target.value;
                  setCustomVal(str);
                  const val = Number(str);
                  if (val >= 1 && val <= 500) {
                    setPageSize(val);
                  }
                }}
                onBlur={() => {
                  if (Number(customVal) < 1 || !customVal) {
                    setCustomVal(String(pageSize));
                  }
                }}
                className="w-10 bg-background/50 hover:bg-background border border-border/30 rounded px-1 py-0.5 text-[10px] font-bold text-center text-foreground focus:outline-none focus:border-primary/50"
              />
            </div>
          </div>

          <div className="h-4 w-px bg-border/50 mx-1 hidden md:block"></div>

          <div className="flex flex-wrap gap-1.5 flex-1">
            {availableTags.slice(0, 8).map(tag => (
              <button 
                key={tag}
                onClick={() => toggleTag(tag)}
                className={`text-[11px] font-mono px-2.5 py-1 rounded-md transition-colors border ${
                  selectedTags.includes(tag) 
                    ? "bg-primary text-primary-foreground border-primary" 
                    : "bg-card text-muted-foreground border-border hover:text-foreground hover:border-foreground/30"
                }`}
              >
                {tag}
              </button>
            ))}
          </div>

          {/* Active Constraints Readout */}
          {activeFilterCount > 0 && (
            <button 
              onClick={resetFilters}
              className="ml-auto text-xs text-destructive hover:underline flex items-center gap-1 px-2"
            >
              Clear Filters ({activeFilterCount})
            </button>
          )}

        </div>

      </div>
    </div>
  );
}
