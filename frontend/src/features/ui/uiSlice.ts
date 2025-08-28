import { createSlice } from '@reduxjs/toolkit';

type UiState = { ready: boolean };

const initialState: UiState = { ready: true };

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {}
});

export default uiSlice.reducer;
