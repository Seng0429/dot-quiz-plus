import { useDispatch, useSelector } from 'react-redux';
import type { PlayerDispatch, PlayerRootState } from './store';

export const usePlayerDispatch = useDispatch.withTypes<PlayerDispatch>();
export const usePlayerSelector = useSelector.withTypes<PlayerRootState>();
