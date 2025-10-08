// FIX: Removed reference to 'vite/client' which was causing a "Cannot find type definition file" error.
// Added a global declaration for `process.env` to align with coding guidelines and resolve
// TypeScript errors for the newly used `process.env.API_KEY`.
declare var process: {
  env: {
    [key: string]: string | undefined;
    API_KEY: string;
  };
};
