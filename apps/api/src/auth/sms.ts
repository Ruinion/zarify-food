import { Injectable, Logger } from "@nestjs/common";

/** SMS gateway. The provider (per country) is not chosen yet; dev logs the message. */
export abstract class SmsSender {
  abstract send(phone: string, text: string): Promise<void>;
}

@Injectable()
export class LogSmsSender extends SmsSender {
  private readonly log = new Logger("SMS");
  async send(phone: string, text: string): Promise<void> {
    // Never log codes in production: replace this sender with a real provider there.
    this.log.log(`to ${phone}: ${text}`);
  }
}
