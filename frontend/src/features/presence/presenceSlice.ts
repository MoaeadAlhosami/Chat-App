import { createSlice } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';

export type PresenceState = {
  onlineUserIds: string[];
  selectedPeerId: string | null;
};

const initialState: PresenceState = {
  onlineUserIds: [],
  selectedPeerId: null
};

function unique(arr: string[]) {
  return Array.from(new Set(arr));
}

const presenceSlice = createSlice({
  name: 'presence',
  initialState,
  reducers: {
    setOnlineIds(state, action: PayloadAction<string[]>) {
      state.onlineUserIds = unique(action.payload);
    },
    setPeerId(state, action: PayloadAction<string | null>) {
      state.selectedPeerId = action.payload;
      try {
        if (action.payload) window.localStorage.setItem('peer_id', action.payload);
        else window.localStorage.removeItem('peer_id');
      } catch {}
    },
    userOnline(state, action: PayloadAction<string>) {
      state.onlineUserIds = unique([...state.onlineUserIds, action.payload]);
    },
    userOffline(state, action: PayloadAction<string>) {
      state.onlineUserIds = state.onlineUserIds.filter((id) => id !== action.payload);
    }
  }
});

export const { setOnlineIds, setPeerId, userOnline, userOffline } = presenceSlice.actions;
export default presenceSlice.reducer;


