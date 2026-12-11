/** The web build has no background location: the courier screens track in the foreground only. */
export async function startBackgroundLocation(_notification: { title: string; body: string }): Promise<boolean> {
  return false;
}

export async function stopBackgroundLocation() {}
