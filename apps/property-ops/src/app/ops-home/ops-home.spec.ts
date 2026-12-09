import { ComponentFixture, TestBed } from '@angular/core/testing';
import { OpsHome } from './ops-home';

describe('OpsHome', () => {
  let component: OpsHome;
  let fixture: ComponentFixture<OpsHome>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OpsHome]
    }).compileComponents();

    fixture = TestBed.createComponent(OpsHome);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render the placeholder content', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('p')?.textContent).toContain('ops-home works!');
  });
});
