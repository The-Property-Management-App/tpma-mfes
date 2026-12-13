import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AccountLookup } from './account-lookup';

describe('AccountLookup', () => {
  let component: AccountLookup;
  let fixture: ComponentFixture<AccountLookup>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AccountLookup]
    }).compileComponents();

    fixture = TestBed.createComponent(AccountLookup);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
