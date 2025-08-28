import { configureStore } from '@reduxjs/toolkit';
import uiReducer from '../features/ui/uiSlice';
import presenceReducer from '../features/presence/presenceSlice';

export const store = configureStore({
  reducer: {
    ui: uiReducer,
    presence: presenceReducer
  }
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
