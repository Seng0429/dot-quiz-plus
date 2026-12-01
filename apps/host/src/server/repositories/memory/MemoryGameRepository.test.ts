/**
 * @jest-environment node
 */
import { runGameRepositoryContract } from '../gameRepositoryContract';
import { MemoryGameRepository } from './MemoryGameRepository';

runGameRepositoryContract('MemoryGameRepository', async () => ({ repo: new MemoryGameRepository() }));
