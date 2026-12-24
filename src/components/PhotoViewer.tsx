import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { IconClose } from './Icons';

/**
 * 사진 전체 보기 (v2.0.35 여행 사진 탭, v2.0.36 여행 목록·요리일지) — 검은 배경에 화면 가득
 * 원본 비율로 보이고 좌우로 넘긴다. ×·빈 곳·Esc 로 닫고, 넘긴 위치는
 * onSlideChange 로 알려 닫은 뒤 원래 자리에도 맞출 수 있게 한다.
 */
export default function PhotoViewer({
  name,
  photos,
  photoUrls,
  slide,
  onSlideChange,
  onClose,
}: {
  name: string;
  photos: string[];
  photoUrls: (string | null)[];
  slide: number;
  onSlideChange: (index: number) => void;
  onClose: () => void;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const slideCount = photos.length;
  const shownSlide = Math.min(slide, Math.max(0, slideCount - 1));

  // 열 때 지금 사진 자리로 바로 맞춘다 (첫 사진이 잠깐 보이지 않게)
  useLayoutEffect(() => {
    const track = trackRef.current;
    if (track) track.scrollTo({ left: shownSlide * track.clientWidth, behavior: 'auto' });
    // 열 때 한 번만 맞춘다 — 이후 위치는 스와이프가 맡는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    document.body.classList.add('is-locked');
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('is-locked');
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return createPortal(
    <div className="tp-photo-viewer" role="dialog" aria-modal="true" aria-label={`${name} 사진 전체 보기`}>
      <div
        className="tp-photo-viewer-track"
        ref={trackRef}
        aria-label={`${name} 사진 — 좌우로 넘기기`}
        onScroll={(event) => {
          const el = event.currentTarget;
          if (el.clientWidth > 0)
            onSlideChange(Math.min(slideCount - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth))));
        }}
      >
        {photos.map((ref, index) => {
          const url = photoUrls[index];
          return (
            <div
              className="tp-photo-viewer-slide"
              key={`${ref}-${index}`}
              onClick={(event) => {
                // 사진 밖 빈 곳을 누르면 닫는다
                if (event.target === event.currentTarget) onClose();
              }}
            >
              {url ? (
                <img
                  src={url}
                  alt={`${name} 사진 ${index + 1}`}
                  draggable={false}
                  loading={Math.abs(index - shownSlide) <= 1 ? 'eager' : 'lazy'}
                  decoding="async"
                />
              ) : (
                <span className="tp-photo-viewer-loading">사진을 불러오는 중이에요</span>
              )}
            </div>
          );
        })}
      </div>
      {slideCount > 1 ? (
        <>
          <span className="tp-feed-count tp-photo-viewer-count" aria-hidden="true">
            {shownSlide + 1}/{slideCount}
          </span>
          <span className="tp-feed-dots tp-photo-viewer-dots">
            {Array.from({ length: slideCount }, (_, index) => (
              <button
                key={index}
                type="button"
                className={index === shownSlide ? 'is-on' : ''}
                aria-label={`${index + 1}번째 사진 보기`}
                onClick={() =>
                  trackRef.current?.scrollTo({
                    left: index * trackRef.current.clientWidth,
                    behavior: 'auto',
                  })
                }
              />
            ))}
          </span>
        </>
      ) : null}
      <button
        className="tp-photo-viewer-close"
        type="button"
        aria-label="전체 보기 닫기"
        title="닫기"
        onClick={onClose}
      >
        <IconClose />
      </button>
    </div>,
    document.body,
  );
}

