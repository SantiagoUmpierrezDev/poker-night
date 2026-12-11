using System.ComponentModel.DataAnnotations;

namespace PokerNight.Api.Contracts;

public sealed class CentsAttribute : ValidationAttribute
{
    public CentsAttribute() : base("The field {0} must have at most 2 decimal places.") { }

    public override bool IsValid(object? value) => value is not decimal d || d % 0.01m == 0;
}
