import { useMutation, useQuery } from '@tanstack/react-query';
import { http } from '../../config/http';
import { API } from '../../config/endpoints';
import type { AuthResponse, User } from './types';
import { setTokens } from './tokenStorage';

export function useRegisterMutation() {
  return useMutation({
    mutationFn: async (body: { username: string; password: string }) => {
      const { data } = await http.post<AuthResponse>(API.auth.register, body);
      setTokens(data.tokens.accessToken, data.tokens.refreshToken);
      localStorage.setItem('me_id', data.user.id);
      return data;
    }
  });
}

export function useLoginMutation() {
  return useMutation({
    mutationFn: async (body: { username: string; password: string }) => {
      const { data } = await http.post<AuthResponse>(API.auth.login, body);
      setTokens(data.tokens.accessToken, data.tokens.refreshToken);
      localStorage.setItem('me_id', data.user.id);
      return data;
    }
  });
}

export function useMeQuery(enabled = true) {
  return useQuery({
    queryKey: ['auth','me'],
    queryFn: async () => {
      const { data } = await http.get<{ user: User }>(API.auth.me);
      return data.user;
    },
    enabled
  });
}

// OTP hooks removed
