export type RunAction = (action: () => Promise<unknown>, success: string) => Promise<boolean>;

export type ConfirmRequest = {
  title: string;
  message: string;
  success: string;
  action: () => Promise<unknown>;
};

export type AskConfirm = (request: ConfirmRequest) => void;
