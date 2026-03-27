import { inject, Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { Song } from '../models/song.models';
import { AuthHttpService } from './auth-http-service';

export type RepeatMode = 'off' | 'all' | 'one';
@Injectable({
  providedIn: 'root',
})
export class MusicPlayerService {
  private authHttpService = inject(AuthHttpService);
  private audio: HTMLAudioElement;
  private currentSongSubject = new BehaviorSubject<Song | null>(null);
  private isPlayingSubject = new BehaviorSubject<boolean>(false);
  private currentTimeSubject = new BehaviorSubject<number>(0);
  private durationSubject = new BehaviorSubject<number>(0);
  private volumeSubject = new BehaviorSubject<number>(1);
  private currentBlobUrl: string | null = null;

  private queueSubject = new BehaviorSubject<Song[]>([]);
  private currentIndexSubject = new BehaviorSubject<number>(-1);

  private isShuffleSubject = new BehaviorSubject<boolean>(false);
  private repeatModeSubject = new BehaviorSubject<RepeatMode>('off');
  private originalQueue: Song[] = [];

  private isExpandedSubject = new BehaviorSubject<boolean>(false);

  public currentSong$ = this.currentSongSubject.asObservable();
  public isPlaying$ = this.isPlayingSubject.asObservable();
  public currentTime$ = this.currentTimeSubject.asObservable();
  public duration$ = this.durationSubject.asObservable();
  public volume$ = this.volumeSubject.asObservable();
  public queue$ = this.queueSubject.asObservable();
  public currentIndex$ = this.currentIndexSubject.asObservable();
  public isShuffle$ = this.isShuffleSubject.asObservable();
  public repeatMode$ = this.repeatModeSubject.asObservable();
  public isExpanded$ = this.isExpandedSubject.asObservable();

  constructor() {
    this.audio = new Audio();
    this.audio.volume = 1;
    this.audio.preload = 'metadata';

    this.audio.addEventListener('timeupdate', () => {
      this.currentTimeSubject.next(this.audio.currentTime);
    });

    this.audio.addEventListener('loadedmetadata', () => {
      this.durationSubject.next(this.audio.duration);
    });

    this.audio.addEventListener('ended', () => {
      this.isPlayingSubject.next(false);
      this.handleSongEnd();
    });

    this.audio.addEventListener('play', () => {
      this.isPlayingSubject.next(true);
    });

    this.audio.addEventListener('pause', () => {
      this.isPlayingSubject.next(false);
    });
  }

  async playSong(song: Song, updateQueue: boolean = true): Promise<void> {
    const isSameSong = this.currentSongSubject.value?.id === song.id;
    if (isSameSong && !this.audio.paused) {
      this.pause();
    } else if (isSameSong && this.audio.paused) {
      this.play();
    } else {
      this.currentSongSubject.next(song);

      if (updateQueue) {
        const queue = this.queueSubject.value;
        const indexInQueue = queue.findIndex((s) => s.id === song.id);
        if (indexInQueue >= 0) {
          this.currentIndexSubject.next(indexInQueue);
        } else {
          this.queueSubject.next([song]);
          this.currentIndexSubject.next(0);
        }
      }

      try {
        await this.loadAudioFromUrl(song.songUrl);
        this.play();
      } catch {
        this.currentSongSubject.next(null);
        this.isPlayingSubject.next(false);
      }
    }
  }

  private async loadAudioFromUrl(url: string): Promise<void> {
    if (this.currentBlobUrl) {
      URL.revokeObjectURL(this.currentBlobUrl);
      this.currentBlobUrl = null;
    }

    const blob = await this.authHttpService.fetchBlob(url);
    const blobUrl = URL.createObjectURL(blob);

    this.currentBlobUrl = blobUrl;
    this.audio.src = blobUrl;

    return new Promise((resolve, reject) => {
      const onCanPlay = () => {
        this.audio.removeEventListener('canplay', onCanPlay);
        this.audio.removeEventListener('error', onError);
        resolve();
      };

      const onError = () => {
        this.audio.removeEventListener('canplay', onCanPlay);
        this.audio.removeEventListener('error', onError);
        reject(new Error('Failed to load audio'));
      };

      this.audio.addEventListener('canplay', onCanPlay);
      this.audio.addEventListener('error', onError);
      this.audio.load();
    });
  }

  play(): void {
    if (this.audio.src) {
      this.audio.play().catch((error) => {
        console.error('Error playing audio:', error);
      });
    }
  }

  pause() {
    this.audio.pause();
  }

  stop(): void {
    this.audio.pause();
    this.audio.currentTime = 0;
    this.currentSongSubject.next(null);
    this.isPlayingSubject.next(false);
    this.currentTimeSubject.next(0);
    this.durationSubject.next(0);
    this.queueSubject.next([]);
    this.currentIndexSubject.next(-1);
    this.isShuffleSubject.next(false);
    this.repeatModeSubject.next('off');
    this.originalQueue = [];

    if (this.currentBlobUrl) {
      URL.revokeObjectURL(this.currentBlobUrl);
      this.currentBlobUrl = null;
    }

    this.audio.src = '';
  }

  togglePlayPause() {
    if (this.audio.paused) {
      this.play();
    } else {
      this.pause();
    }
  }

  seekTo(time: number) {
    this.audio.currentTime = time;
  }

  setVolumne(volume: number) {
    this.audio.volume = volume;
    this.volumeSubject.next(volume);
  }

  getCurrentSong(): Song | null {
    return this.currentSongSubject.value;
  }

  isPlaying(): boolean {
    return this.isPlayingSubject.value;
  }

  setQueue(songs: Song[], startIndex: number = 0): void {
    this.queueSubject.next(songs);
    this.currentIndexSubject.next(startIndex);

    if (songs.length > 0 && startIndex >= 0 && startIndex < songs.length) {
      this.playSong(songs[startIndex], false);
    }
  }

  handleSongEnd() {}
}
