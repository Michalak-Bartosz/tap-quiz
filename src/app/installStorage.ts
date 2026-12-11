import { installResilientStorage } from './resilientStorage';

// Imported first by main.tsx so that every later module sees the forgiving storage.
installResilientStorage();
